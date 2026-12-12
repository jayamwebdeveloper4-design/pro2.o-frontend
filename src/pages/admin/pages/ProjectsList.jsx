import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import Pagination from '../../../components/Pagination';
import React, { useState, useEffect, useRef } from "react";

import { useNavigate, useSearchParams } from "react-router-dom";

import { useSelector } from "react-redux";

import { useToast } from "../../../context/ToastContext";

import { useConfirmation } from "../../../context/ConfirmationContext";

import { getProjects, getAdminProjectsTableList, getProjectModules, deleteProject, updateProject, mapProjectToFrontend, updateProjectEmployeeAccess, getProjectEmployeeUpdates } from "../../../api/projectService";

import { addRequest } from "../../../api/requestsService";

import { formatDateOnly } from "../../../utils/dateFormatter";
import ProjectUpdatesModal from '../../../components/ProjectUpdatesModal';
import ProjectLiveChecklistModal from '../../../components/ProjectLiveChecklistModal';
import ProjectCredentialsModal from '../../../components/ProjectCredentialsModal';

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

  // Sync search input with value when dropdown is closed
  useEffect(() => {
    if (!isOpen) {
      setSearch(value || "");
    }
  }, [value, isOpen]);

  // Click outside listener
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

  const filteredOptions = (Array.isArray(options) ? options : []).filter(option => {
    const text = typeof option === 'object' ? option.name : option;
    if (search === value) return true;
    return text.toLowerCase().includes(search.toLowerCase());
  });

  const handleSelect = (option) => {
    const val = typeof option === 'object' ? option.name : option;
    onChange(val);
    setSearch(val);
    setIsOpen(false);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    setIsOpen(true);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        const exactMatch = filteredOptions.find(opt => {
          const text = typeof opt === 'object' ? opt.name : opt;
          return text.toLowerCase() === search.toLowerCase();
        });
        handleSelect(exactMatch || filteredOptions[0]);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setSearch(value || "");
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
          onFocus={() => { if (!disabled) setIsOpen(true); }}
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
          <span className="material-symbols-outlined text-[20px] transition-transform duration-200" style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}>
            keyboard_arrow_down
          </span>
        </button>
      </div>

      {isOpen && !disabled && (
        <div className="absolute z-[110] w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg max-h-48 overflow-y-auto scrollbar-thin py-1">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option, idx) => {
              const text = typeof option === 'object' ? option.name : option;
              const isSelected = text === value;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelect(option)}
                  className={`w-full text-left px-4 py-2 text-sm transition-colors hover:bg-primary/5 flex items-center justify-between ${isSelected ? "text-primary font-bold bg-primary/5" : "text-on-surface font-medium"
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



const REQUEST_OPTIONS = [
  "Feature Request",
  "Bug Fix",
  "Issues for Logic/flow",
  "Improvement",
  "Change request",
  "Doubts",
  "Confirm before implementation",
  "Move on Live",
  "Move on Demo"
];

const ProjectsList = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const canEdit = user?.role === 'admin' || !!user?.permissions?.projects?.edit;
  const canDelete = user?.role === 'admin' || !!user?.permissions?.projects?.delete;
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const getInitialSearch = () => {
    const urlVal = searchParams.get("search");
    if (urlVal !== null) {
      return urlVal;
    }
    return sessionStorage.getItem("admin_projects_search") || "";
  };

  const [searchTerm, setSearchTerm] = useState(getInitialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(getInitialSearch);
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  // Server-side Pagination & Stats
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProjects, setTotalProjects] = useState(0);
  const PAGE_SIZE = 20;

  const [statusCounts, setStatusCounts] = useState({
    completed: 0,
    inProgress: 0,
    pending: 0,
    onHold: 0,
    notStarted: 0,
  });

  // Send Request Modal state
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [selectedRequestProject, setSelectedRequestProject] = useState(null);
  const [requestModule, setRequestModule] = useState("");
  const [requestType, setRequestType] = useState("Feature Request");
  const [requestMessage, setRequestMessage] = useState("");
  const [requestAttachment, setRequestAttachment] = useState(null);
  const [isSendingRequest, setIsSendingRequest] = useState(false);

  // Access Modal state
  const [isAccessModalOpen, setIsAccessModalOpen] = useState(false);
  const [selectedAccessProject, setSelectedAccessProject] = useState(null);
  const [accessDevList, setAccessDevList] = useState([]);
  const [selectedDevId, setSelectedDevId] = useState("");
  const [devAccessMap, setDevAccessMap] = useState({});
  const [isSavingAccess, setIsSavingAccess] = useState(false);

  // Updates Modal State & Unread Counts
  const [selectedUpdatesProject, setSelectedUpdatesProject] = useState(null);
  const [unreadMap, setUnreadMap] = useState({});

  // Live Launch Checklist Modal State
  const [isLiveChecklistOpen, setIsLiveChecklistOpen] = useState(false);
  const [selectedLiveProject, setSelectedLiveProject] = useState(null);

  // Project Credentials Modal State
  const [selectedCredentialsProject, setSelectedCredentialsProject] = useState(null);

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

  const DEFAULT_PERMISSIONS = [
    { name: "Module", canAdd: false, canEdit: false },
    { name: "Sub-Module", canAdd: false, canEdit: false },
    { name: "Task", canAdd: false, canEdit: false },
    { name: "Import Excel", canAdd: false, canEdit: false },
    { name: "Export Excel", canAdd: false, canEdit: false },
    { name: "Timesheet Manual", canAdd: false, canEdit: false },
  ];

  const handleOpenAccessModal = async (project) => {
    let projToUse = project;
    if (!project.modules || project.modules.length === 0) {
      try {
        const modRes = await getProjectModules(project.id);
        if (modRes.success && Array.isArray(modRes.modules)) {
          projToUse = { ...project, modules: modRes.modules };
        }
      } catch (e) {
        // Fallback to project employees
      }
    }
    setSelectedAccessProject(projToUse);

    // Extract ONLY developers assigned to modules / submodules
    const devMap = new Map();

    const addDev = (devObj) => {
      if (!devObj) return;

      if (typeof devObj === "string") {
        const trimmed = devObj.trim();
        if (!trimmed) return;

        // If trimmed is a 24-character Mongo ObjectId, resolve name from project assigned employees
        const isMongoId = /^[0-9a-fA-F]{24}$/.test(trimmed);
        let realName = trimmed;
        let realRole = "";
        let realId = trimmed;

        if (isMongoId) {
          const matchEmp = (project.employees || []).find(e =>
            typeof e === "object" && e && (String(e._id || e.id || e.employeeId) === trimmed)
          );
          if (matchEmp && matchEmp.name) {
            realName = matchEmp.name;
            realRole = matchEmp.position || matchEmp.role || "";
            realId = String(matchEmp.id || matchEmp._id || trimmed);
          }
        }

        const nameKey = realName.trim().toLowerCase();
        if (!devMap.has(nameKey)) {
          devMap.set(nameKey, { id: realId, name: realName, role: realRole });
        }
        return;
      }

      const idVal = String(devObj._id || devObj.id || devObj.employeeId || devObj.name || "").trim();
      let nameVal = devObj.name || devObj.employeeName || devObj.developer || idVal;

      if (!nameVal || /^[0-9a-fA-F]{24}$/.test(nameVal)) {
        const matchEmp = (project.employees || []).find(e =>
          typeof e === "object" && e && (String(e._id || e.id || e.employeeId) === idVal)
        );
        if (matchEmp && matchEmp.name) nameVal = matchEmp.name;
      }

      const roleVal = devObj.role || devObj.position || devObj.designation || "";
      const nameKey = (nameVal || idVal).trim().toLowerCase();
      if (nameKey && !devMap.has(nameKey)) {
        devMap.set(nameKey, { id: idVal, name: nameVal || idVal, role: roleVal });
      }
    };

    // Extract ONLY developers assigned to modules and submodules
    (project.modules || []).forEach(m => {
      if (m.developer) {
        m.developer.split(',').forEach(d => addDev(d.trim()));
      }
      if (m.developerId) {
        m.developerId.split(',').forEach(id => addDev(id.trim()));
      }
      (m.submodules || m.subModules || []).forEach(sm => {
        if (sm.developer) {
          sm.developer.split(',').forEach(d => addDev(d.trim()));
        }
        if (sm.developerId) {
          sm.developerId.split(',').forEach(id => addDev(id.trim()));
        }
      });
    });

    // Fallback: If no module-level developers are assigned yet, fallback to project-level assigned employees
    if (devMap.size === 0) {
      const rawDevs = Array.isArray(project.employees) ? project.employees : [];
      rawDevs.forEach(addDev);
    }

    const devList = Array.from(devMap.values());
    setAccessDevList(devList);

    // Initialize access map per developer
    const map = {};
    const savedAccesses = Array.isArray(project.employeeAccess) ? project.employeeAccess : [];

    devList.forEach((dev) => {
      const devIdStr = String(dev.id || dev.name);
      const existingDevAccess = savedAccesses.find(
        (ea) => (ea.employeeId && String(ea.employeeId) === devIdStr) ||
          (ea.employeeName && ea.employeeName.trim().toLowerCase() === String(dev.name).trim().toLowerCase())
      );

      if (existingDevAccess && Array.isArray(existingDevAccess.accesses)) {
        map[devIdStr] = DEFAULT_PERMISSIONS.map((def) => {
          const match = existingDevAccess.accesses.find(
            (a) => a.name && (
              a.name.trim().toLowerCase() === def.name.trim().toLowerCase() ||
              (def.name.toLowerCase().includes("timesheet") && (a.name.toLowerCase().includes("timesheet") || a.name.toLowerCase().includes("time sheet")))
            )
          );
          if (match) {
            const isTs = def.name.toLowerCase().includes("timesheet");
            const tsVal = Boolean(match.canAdd || match.canEdit);
            return {
              name: def.name,
              canAdd: isTs ? tsVal : (match.canAdd ?? false),
              canEdit: isTs ? tsVal : (match.canEdit ?? false),
            };
          }
          return { ...def };
        });
      } else {
        map[devIdStr] = DEFAULT_PERMISSIONS.map((def) => ({ ...def }));
      }
    });

    setDevAccessMap(map);
    setSelectedDevId(devList.length > 0 ? String(devList[0].id || devList[0]._id || devList[0].name) : "");
    setIsAccessModalOpen(true);
  };

  const handleToggleAccess = (devId, accIndex, field) => {
    setDevAccessMap((prev) => {
      const currentList = prev[devId] || DEFAULT_PERMISSIONS.map((def) => ({ ...def }));
      const updated = currentList.map((item, idx) => {
        if (idx === accIndex) {
          const newVal = !item[field];
          if (item.name.toLowerCase().includes("timesheet") || item.name.toLowerCase().includes("time sheet")) {
            return { ...item, canAdd: newVal, canEdit: newVal };
          }
          return { ...item, [field]: newVal };
        }
        return item;
      });
      return { ...prev, [devId]: updated };
    });
  };

  const handleSaveProjectAccess = async (e) => {
    e.preventDefault();
    if (!selectedAccessProject) return;

    try {
      setIsSavingAccess(true);
      const payload = accessDevList.map((dev) => {
        const devIdStr = String(dev.id || dev._id || dev.name);
        return {
          employeeId: devIdStr,
          employeeName: dev.name,
          accesses: devAccessMap[devIdStr] || DEFAULT_PERMISSIONS,
        };
      });

      const res = await updateProjectEmployeeAccess(selectedAccessProject.id, payload);
      if (res.success) {
        toast.success("Project developer access updated successfully");
        setIsAccessModalOpen(false);
        fetchProjects();
      } else {
        toast.error(res.message || "Failed to update access");
      }
    } catch (err) {
      console.error("Save project access error:", err);
      toast.error("Failed to update project employee access");
    } finally {
      setIsSavingAccess(false);
    }
  };



  // Derived state for lead employee, modules
  const leadEmployee = selectedRequestProject?.employees?.find(
    (emp) => emp.isLead === true || String(emp.isLead) === "true"
  );
  const requestModuleOptions = selectedRequestProject?.modules || [];

  const handleOpenRequestModal = async (project) => {
    let projToUse = project;
    if (!project.modules || project.modules.length === 0) {
      try {
        const modRes = await getProjectModules(project.id);
        if (modRes.success && Array.isArray(modRes.modules)) {
          projToUse = { ...project, modules: modRes.modules };
        }
      } catch (e) {
        // Quietly fallback
      }
    }
    setSelectedRequestProject(projToUse);
    setRequestModule("");
    setRequestType("Feature Request");
    setRequestMessage("");
    setRequestAttachment(null);
    setIsRequestModalOpen(true);
  };

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!leadEmployee) {
      toast.error("Cannot send request: No Project Lead assigned to this project.");
      return;
    }
    if (!requestMessage.trim()) {
      toast.error("Please enter a request message.");
      return;
    }

    setIsSendingRequest(true);
    const formData = new FormData();
    formData.append("requestTo", leadEmployee.name);
    formData.append("projectName", selectedRequestProject.name);

    formData.append("module", requestModule || "—");
    formData.append("requestType", requestType);
    formData.append("requestMessage", requestMessage.trim());
    if (requestAttachment) {
      formData.append("requestAttachments", requestAttachment);
    }

    try {
      const res = await addRequest(formData);
      if (res.success) {
        toast.success(`Request sent successfully to Project Lead (${leadEmployee.name})`);
        setIsRequestModalOpen(false);
      } else {
        toast.error(res.message || "Failed to send request");
      }
    } catch (err) {
      console.error("Error sending request:", err);
      toast.error(err.response?.data?.message || "Failed to send request");
    } finally {
      setIsSendingRequest(false);
    }
  };

  const handleClearSearch = () => {
    sessionStorage.removeItem("admin_projects_search");
    setSearchTerm("");
    setDebouncedSearch("");
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("search");
    setSearchParams(newParams, { replace: true });
  };

  // Sync state if URL query parameter changes externally (e.g. browser back/forward)
  useEffect(() => {
    const urlQuery = searchParams.get("search");
    if (urlQuery !== null) {
      if (urlQuery !== searchTerm) {
        setSearchTerm(urlQuery);
        setDebouncedSearch(urlQuery);
        if (urlQuery.trim()) {
          sessionStorage.setItem("admin_projects_search", urlQuery.trim());
        } else {
          sessionStorage.removeItem("admin_projects_search");
        }
      }
    }
  }, [searchParams]);

  // Debounce search input so backend isn't spammed on every keystroke
  useEffect(() => {
    if (!searchTerm) {
      sessionStorage.removeItem("admin_projects_search");
      setDebouncedSearch("");
      return;
    }
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Sync URL query param and sessionStorage with debounced search
  useEffect(() => {
    const currentUrlParam = searchParams.get("search") || "";
    const trimmed = debouncedSearch.trim();

    if (trimmed) {
      sessionStorage.setItem("admin_projects_search", trimmed);
    } else {
      sessionStorage.removeItem("admin_projects_search");
    }

    if (trimmed !== currentUrlParam) {
      const newParams = new URLSearchParams(searchParams);
      if (trimmed) {
        newParams.set("search", trimmed);
      } else {
        newParams.delete("search");
      }
      setSearchParams(newParams, { replace: true });
    }
  }, [debouncedSearch]);

  // Reset to first page when search or status filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, statusFilter]);

  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      const res = await getAdminProjectsTableList({
        page: currentPage,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        status: statusFilter,
      });
      if (res.success && res.projects) {
        const mapped = res.projects.map(mapProjectToFrontend);
        setProjects(mapped);

        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalProjects(res.pagination.totalProjects || 0);
        } else {
          setTotalPages(1);
          setTotalProjects(mapped.length);
        }

        if (res.counts) {
          setStatusCounts(res.counts);
        }

        // Set unread counts from single batch backend response (zero extra HTTP calls)
        if (res.unreadCounts) {
          setUnreadMap(res.unreadCounts);
        }
      }
    } catch (err) {
      console.error("Error fetching projects:", err);
      toast.error("Failed to load projects");
    } finally {
      setIsLoading(false);
    }
  };

  // Load projects from backend on page, search, or status change
  useEffect(() => {
    fetchProjects();
  }, [currentPage, debouncedSearch, statusFilter]);

  const handleStatusChange = async (projectId, newStatus) => {
    try {
      const res = await updateProject(projectId, { projectStatus: newStatus });
      if (res.success) {
        toast.success(`Project status changed to "${newStatus}"`);
        fetchProjects();
      } else {
        toast.error(res.message || "Failed to update status");
      }
    } catch (err) {
      console.error("Error updating project status:", err);
      toast.error("Failed to update status");
    }
  };

  const handleDelete = (id, name) => {
    confirm({
      title: "Delete Project",
      message: `Are you sure you want to delete the project "${name}"? This will permanently remove all associated modules, employees, and documents.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteProject(id);
          if (res.success) {
            toast.success("Project deleted successfully");
            if (projects.length === 1 && currentPage > 1) {
              setCurrentPage((prev) => prev - 1);
            } else {
              fetchProjects();
            }
          }
        } catch (err) {
          console.error("Error deleting project:", err);
          toast.error("Failed to delete project");
        }
      },
    });
  };

  // Currency formatter
  const formatCurrency = (val) => {
    if (val === "Not Applicable" || (typeof val === "string" && val.toLowerCase() === "not applicable")) {
      return "Not Applicable";
    }
    if (val === null || val === undefined || val === "" || isNaN(Number(val))) {
      return "—";
    }
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const completedCount = statusCounts.completed;
  const inProgressCount = statusCounts.inProgress;
  const pendingCount = statusCounts.pending;
  const onHoldCount = statusCounts.onHold;
  const notStartedCount = statusCounts.notStarted;

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Project List</h2>
            <FrequentlyAccessedStar
              name="Projects"
              path="/admin/projects"
              icon="business_center"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Manage your ongoing and future projects, modules, timelines, and budgets.
          </p>
        </div>

      </div>

      {/* Status summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card: Completed */}
        <div className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
            <Icon name="check_circle" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">Completed</span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">{completedCount}</span>
          </div>
        </div>

        {/* Card: In Progress */}
        <div className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <Icon name="sync" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">In Progress</span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">{inProgressCount}</span>
          </div>
        </div>

        {/* Card: Pending */}
        <div className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center flex-shrink-0">
            <Icon name="pending_actions" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">Pending</span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">{pendingCount}</span>
          </div>
        </div>

        {/* Card: On Hold */}
        <div className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
            <Icon name="pause_circle" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">On Hold</span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">{onHoldCount}</span>
          </div>
        </div>

        {/* Card: Not Started */}
        <div className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center flex-shrink-0 border border-outline-variant/20">
            <Icon name="schedule" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">Not Started</span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">{notStartedCount}</span>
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
            placeholder="Search by project or client..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
        {canEdit && (
          <button
            onClick={() => navigate("/admin/projects/add")}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
          >
            <Icon name="add_circle" size={18} />
            Add Project
          </button>
        )}
        {/* Status Tabs */}
        <div className="flex bg-surface-container-low border border-outline-variant/20 rounded-xl p-1 gap-1 self-start lg:self-auto overflow-x-auto scrollbar-none max-w-full">
          {[
            { label: "All", value: "All" },
            { label: "Ongoing", value: "In Progress" },
            { label: "Not Started", value: "Not Started" },
            { label: "Pending", value: "Pending" },
            { label: "On Hold", value: "On Hold" },
            { label: "Completed", value: "Completed" },
          ].map((tab) => {
            const isActive = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all duration-200 cursor-pointer whitespace-nowrap ${isActive
                  ? "bg-primary text-white shadow-sm"
                  : "text-on-surface-variant/80 hover:text-on-surface hover:bg-surface-container-high"
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Projects Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20 text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  #
                </th>
                <th className="py-3.5 px-4 w-1 whitespace-nowrap">
                  Project Name
                </th>
                <th className="py-3.5 px-3 text-left w-1 whitespace-nowrap">
                  Manage Module
                </th>
                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  Access
                </th>
                <th className="py-3.5 px-4 w-1 whitespace-nowrap max-w-[240px]">
                  Last Updated Link
                </th>

                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  Actions
                </th>
                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  Status
                </th>
                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  Live Checklist
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={8}
                  message="Loading projects..."
                  subMessage="Fetching the latest project records and team assignments."
                  icon="work"
                />
              ) : projects.length > 0 ? (
                projects.map((project, index) => {
                  let statusColor = "bg-surface-container text-on-surface-variant border-outline-variant/20";
                  if (project.status === "In Progress") {
                    statusColor = "bg-blue-50 text-blue-800 border-blue-200";
                  } else if (project.status === "Pending") {
                    statusColor = "bg-orange-50 text-orange-800 border-orange-200";
                  } else if (project.status === "Completed") {
                    statusColor = "bg-green-50 text-green-800 border-green-200";
                  } else if (project.status === "On Hold") {
                    statusColor = "bg-amber-50 text-amber-800 border-amber-200";
                  } else if (project.status === "Not Started") {
                    statusColor = "bg-gray-100 text-gray-600 border-gray-300";
                  }

                  const isCompleted = (project.status || "").trim().toLowerCase() === "completed";
                  const isOverdue = !isCompleted && Boolean(
                    project.isOverdue ||
                    project.isOverTime ||
                    (project.totalProjectMinutes > 0 && project.totalActualMinutes > project.totalProjectMinutes) ||
                    (() => {
                      const projMins = project.totalProjectMinutes || (project.totalHours ? Math.round((parseFloat(String(project.totalHours).replace(/[^0-9.]/g, '')) || 0) * 60) : 0);
                      const actMins = project.totalActualMinutes || (project.actualHours ? Math.round((parseFloat(String(project.actualHours).replace(/[^0-9.]/g, '')) || 0) * 60) : 0);
                      return projMins > 0 && actMins > projMins;
                    })()
                  );
                  const assignedEmps = Array.isArray(project.employees) ? project.employees : [];
                  const empCount = assignedEmps.length;

                  return (
                    <tr
                      key={project.id}
                      className={`transition-all duration-200 border-l-4 ${isOverdue
                        ? "bg-red-50/80 hover:bg-red-100/90 text-red-950 border-l-red-500 border-red-200/60 animate-pulse-slow"
                        : "hover:bg-surface-container-lowest/50 border-l-transparent"
                        }`}
                    >
                      <td className="py-3.5 px-3 text-center align-middle w-1 whitespace-nowrap text-xs font-bold text-on-surface-variant">
                        {(currentPage - 1) * PAGE_SIZE + index + 1}
                      </td>
                      <td className="py-3.5 px-4 align-middle w-1 whitespace-nowrap">
                        <button
                          onClick={() => navigate(`/admin/projects/${project.id}?tab=submodules`)}
                          className="font-bold text-primary hover:underline text-sm text-left cursor-pointer transition-all inline-flex items-center gap-1.5 leading-snug whitespace-nowrap group"
                          title="Click to view Sub-Modules"
                        >
                          <span>{project.name}</span>
                          <Icon
                            name="touch_app"
                            size={16}
                            className="text-primary/70 group-hover:text-primary group-hover:scale-110 transition-transform flex-shrink-0"
                          />
                        </button>
                        {project.client && (
                          <div className="text-xs text-on-surface-variant mt-0.5 font-medium whitespace-nowrap">
                            Client: {project.client}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-left align-middle w-1 whitespace-nowrap">
                        <button
                          onClick={() => navigate(`/admin/projects/${project.id}/modules`)}
                          className="px-3 py-1.5 bg-primary text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-primary/10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                          title="Manage Project Modules"
                        >
                          <Icon name="view_module" size={16} />
                          Manage Module
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle w-1 whitespace-nowrap">
                        {canEdit ? (
                          <button
                            onClick={() => handleOpenAccessModal(project)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-emerald-500/20 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                            title="Configure Developer Access Permissions"
                          >
                            <Icon name="admin_panel_settings" size={16} />
                            Access
                          </button>
                        ) : (
                          <span className="text-xs text-on-surface-variant/40 italic">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-middle w-1 whitespace-nowrap max-w-[240px]">
                        {(() => {
                          const lastLink = getLastUpdatedLink(project.urls);
                          if (!lastLink || !lastLink.url) {
                            return <span className="text-xs text-on-surface-variant/40 italic">—</span>;
                          }
                          const parsed = parseLinks(lastLink.url);
                          return (
                            <div className="flex flex-col max-w-[220px]">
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
                                      className="text-xs text-primary hover:underline flex items-center gap-1 truncate"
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
                        })()}
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle w-1 whitespace-nowrap">
                        <div className="flex justify-center items-center gap-1">
                          {/* Employee Updates User Button */}
                          <button
                            type="button"
                            onClick={() => setSelectedUpdatesProject(project)}
                            className="relative p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title={
                              unreadMap[project.id] > 0
                                ? `${unreadMap[project.id]} unread employee update(s) for this project. Click to view!`
                                : "View employee updates for this project"
                            }
                          >
                            <Icon name="person" size={18} />
                            {unreadMap[project.id] > 0 && (
                              <>
                                <span className="absolute top-1 right-1 w-2 h-2 bg-rose-500 rounded-full animate-ping" />
                                <span className="absolute top-1 right-1 w-2 h-2 bg-rose-600 rounded-full ring-2 ring-white" />
                              </>
                            )}
                          </button>

                          {/* Project Credentials Button (Hidden for Static Website) */}
                          {(() => {
                            const pType = (project.type || project.projectType || "").toString().trim().toLowerCase();
                            const isStaticWebsite = pType === "static website" || pType.includes("static");
                            if (isStaticWebsite) return null;

                            return (
                              <button
                                type="button"
                                onClick={() => setSelectedCredentialsProject(project)}
                                className="relative p-1.5 text-on-secondary-container hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center group"
                                title={
                                  (project.credentialsCount || (project.credentials && project.credentials.length) || 0) > 0
                                    ? `Project Credentials (${project.credentialsCount || project.credentials.length}) - Admin link & passwords`
                                    : "Project Credentials (Admin link, username, password)"
                                }
                              >
                                <Icon name="vpn_key" size={17} className="text-emerald-600 group-hover:scale-110 transition-transform" />
                                {(project.credentialsCount || (project.credentials && project.credentials.length) || 0) > 0 && (
                                  <span className="absolute -top-1 -right-1 px-1 min-w-[14px] h-[14px] bg-emerald-600 text-white text-[9px] font-extrabold rounded-full flex items-center justify-center ring-1 ring-white">
                                    {project.credentialsCount || project.credentials.length}
                                  </span>
                                )}
                              </button>
                            );
                          })()}

                          {canEdit && (
                            <>
                              <button
                                onClick={() => navigate(`/admin/projects/${project.id}/edit`)}
                                className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                title="Edit project details"
                              >
                                <Icon name="edit" size={18} />
                              </button>
                              {(project.status === "In Progress" || project.status === "Pending") && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(project.id, "On Hold")}
                                  className="p-1.5 text-amber-600 hover:text-amber-700 hover:bg-amber-100/60 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                  title="Put On Hold"
                                >
                                  <Icon name="pause_circle" size={18} />
                                </button>
                              )}
                              {project.status === "On Hold" && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(project.id, "In Progress")}
                                  className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-100/60 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                  title="Mark In Progress"
                                >
                                  <Icon name="play_circle" size={18} />
                                </button>
                              )}
                            </>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => handleDelete(project.id, project.name)}
                              className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Delete"
                            >
                              <Icon name="delete" size={18} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle w-1 whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap ${statusColor}`}
                        >
                          {project.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-center align-middle w-1 whitespace-nowrap">
                        {project.projectCategory === "Existing Project" ? (
                          <span className="text-xs text-on-surface-variant/40 italic">—</span>
                        ) : (
                          <div className="flex flex-col items-center gap-1">
                            <button
                              onClick={() => {
                                setSelectedLiveProject(project);
                                setIsLiveChecklistOpen(true);
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 mx-auto transition-all shadow-sm ${project.isLiveLaunched
                                ? "bg-green-600 hover:bg-green-700 active:scale-95 cursor-pointer"
                                : "bg-red-600 hover:bg-red-700 active:scale-95 cursor-pointer animate-pulse"
                                }`}
                              title="Manage Live Launch Checklist"
                            >
                              <span>{project.isLiveLaunched ? "Live" : "Not Live"}</span>
                            </button>
                            {project.isLiveLaunched && project.liveLaunchedAt && (
                              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                {formatDateOnly(project.liveLaunchedAt)}
                              </span>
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
                    colSpan="9"
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No projects found. Click "Add Project" to start.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Reusable Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalProjects}
          pageSize={PAGE_SIZE}
          onPageChange={(page) => setCurrentPage(page)}
          itemLabel="projects"
          isLoading={isLoading}
        />
      </div>

      {/* ── Send Request to Lead Modal ────────────────────────────────────── */}
      {isRequestModalOpen && selectedRequestProject && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsRequestModalOpen(false)} />
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[700px] relative z-10 border border-outline-variant/30 flex flex-col max-h-[90vh] animate-toast-in">

            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0 rounded-t-xl">
              <h3 className="font-bold text-on-surface text-base flex items-center gap-2">
                <Icon name="send" size={22} className="text-primary" />
                Send Request to Project Lead
              </h3>
              <button
                onClick={() => setIsRequestModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSendRequest} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">

                {/* 2-Column Grid Layout */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                  {/* Project Info */}
                  <div className="md:col-span-2 bg-surface-container-low p-3.5 rounded-lg border border-outline-variant/20 space-y-2 text-xs text-on-surface-variant">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-on-surface-variant/70">Project Name:</span>
                      <span className="font-bold text-on-surface">{selectedRequestProject.name}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-on-surface-variant/70">Project Lead (Recipient):</span>
                      {leadEmployee ? (
                        <span className="font-bold text-primary px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20">
                          {leadEmployee.name}
                        </span>
                      ) : (
                        <span className="font-bold text-error px-2.5 py-1 rounded-lg bg-error/10 border border-error/20">
                          No Lead Assigned
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Warning if no Lead */}
                  {!leadEmployee && (
                    <div className="md:col-span-2 p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg flex gap-3 text-xs">
                      <Icon name="warning" size={20} className="text-amber-700  flex-shrink-0" />
                      <p className="font-medium leading-normal">
                        This project does not have an assigned employee designated as the Project Lead. You must promote an assigned team member to Project Lead before sending requests.
                      </p>
                    </div>
                  )}

                  {/* Module selection */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-on-surface flex items-center gap-1">
                      Select Module
                    </label>
                    <SearchableSelect
                      value={requestModule}
                      onChange={(val) => setRequestModule(val || "")}
                      options={requestModuleOptions}
                      placeholder="Search and select module..."
                    />
                  </div>

                  {/* Request Type */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-on-surface flex items-center gap-1">
                      Request Type
                      <span className="text-error ml-0.5">*</span>
                    </label>
                    <select
                      value={requestType}
                      onChange={(e) => setRequestType(e.target.value)}
                      className="w-full h-10 px-3 bg-white border border-outline-variant/40 rounded-lg text-sm text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all cursor-pointer"
                    >
                      {REQUEST_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Upload Attachment */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-sm font-bold text-on-surface flex items-center gap-1">
                      Upload Attachment
                    </label>
                    <div className="flex border border-outline-variant/30 rounded-lg overflow-hidden bg-surface-container-low text-xs items-center h-10">
                      <label className="px-3 bg-surface-container border-r border-outline-variant/30 h-full flex items-center font-bold text-on-surface-variant cursor-pointer hover:bg-surface-container-high transition-colors text-sm">
                        Choose File
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => setRequestAttachment(e.target.files[0])}
                          style={{ display: "none" }}
                        />
                      </label>
                      <span className="px-3 text-on-surface-variant truncate font-medium flex-1 text-sm">
                        {requestAttachment ? requestAttachment.name : "No file chosen"}
                      </span>
                      {requestAttachment && (
                        <button
                          type="button"
                          onClick={() => setRequestAttachment(null)}
                          className="text-error hover:bg-error/5 p-2 h-full flex items-center justify-center cursor-pointer border-l border-outline-variant/10"
                        >
                          <Icon name="close" size={18} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Message (spans 2 columns) */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-sm font-bold text-on-surface flex items-center gap-1">
                      Message
                      <span className="text-error ml-0.5">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={requestMessage}
                      onChange={(e) => setRequestMessage(e.target.value)}
                      placeholder="Type your request details here..."
                      className="w-full px-3 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all leading-relaxed font-medium resize-none"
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
                  disabled={!leadEmployee || isSendingRequest}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100"
                >
                  {isSendingRequest ? "Sending..." : "Send Request"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* CONFIGURE PROJECT EMPLOYEE ACCESS MODAL */}
      {isAccessModalOpen && selectedAccessProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsAccessModalOpen(false)} />
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[560px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 animate-fade-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <div>
                <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                  <Icon name="admin_panel_settings" size={22} className="text-primary" />
                  Configure Employee Edit Access
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5 font-medium">
                  Project: <span className="font-bold text-primary">{selectedAccessProject.name}</span>
                </p>
              </div>
              <button onClick={() => setIsAccessModalOpen(false)} className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center">
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveProjectAccess} className="p-6 space-y-4 overflow-y-auto">
              {accessDevList.length > 0 ? (
                <>
                  <div className="space-y-1.5">
                    <label className="font-bold text-sm text-[#4b5563]">
                      Select Developer
                    </label>
                    <select
                      value={selectedDevId}
                      onChange={(e) => setSelectedDevId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-sm text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                    >
                      <option value="">-- Select Developer --</option>
                      {accessDevList.map((dev) => {
                        const dId = String(dev.id || dev._id || dev.name);
                        return (
                          <option key={dId} value={dId}>
                            {dev.name} {dev.role ? `(${dev.role})` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {!selectedDevId ? (
                    <div className="py-8 px-4 text-center text-xs text-on-surface-variant/70 font-medium bg-surface-container-low/60 border border-dashed border-outline-variant/30 rounded-lg mt-3">
                      Please choose a developer from the dropdown above to view and configure their access permissions.
                    </div>
                  ) : (
                    <div className="border border-outline-variant/20 rounded-lg overflow-hidden mt-3">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-surface-container/50 border-b border-outline-variant/20">
                            <th className="py-2.5 px-3.5 font-bold text-on-surface-variant/70 uppercase">Access Name</th>
                            <th className="py-2.5 px-3.5 font-bold text-on-surface-variant/70 uppercase text-center w-[110px]">Add Access</th>
                            <th className="py-2.5 px-3.5 font-bold text-on-surface-variant/70 uppercase text-center w-[110px]">Edit Access</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/20 bg-white">
                          {(devAccessMap[selectedDevId] || DEFAULT_PERMISSIONS).map((acc, index) => {
                            const isSingleAction = acc.name === "Import Excel" || acc.name === "Export Excel" || acc.name.toLowerCase().includes("timesheet") || acc.name.toLowerCase().includes("time sheet");
                            return (
                              <tr key={acc.name} className="hover:bg-surface-container-lowest/40">
                                <td className="py-2.5 px-3.5 font-semibold text-on-surface">{acc.name}</td>
                                <td className="py-2.5 px-3.5 text-center">
                                  <label className="inline-flex items-center cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={acc.canAdd}
                                      onChange={() => handleToggleAccess(selectedDevId, index, "canAdd")}
                                      className="w-4 h-4 text-primary focus:ring-primary rounded cursor-pointer"
                                    />
                                  </label>
                                </td>
                                <td className="py-2.5 px-3.5 text-center">
                                  {isSingleAction ? (
                                    <span className="text-on-surface-variant/40">—</span>
                                  ) : (
                                    <label className="inline-flex items-center cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={acc.canEdit}
                                        onChange={() => handleToggleAccess(selectedDevId, index, "canEdit")}
                                        className="w-4 h-4 text-primary focus:ring-primary rounded cursor-pointer"
                                      />
                                    </label>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-8 text-center text-sm text-on-surface-variant/70 font-medium">
                  No developers assigned to this project yet. Assign tos in module/submodule settings first.
                </div>
              )}

              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAccessModalOpen(false)}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAccess || accessDevList.length === 0}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2 disabled:opacity-50"
                >
                  {isSavingAccess ? "Updating..." : "Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Project Updates Modal */}
      <ProjectUpdatesModal
        isOpen={Boolean(selectedUpdatesProject)}
        onClose={() => setSelectedUpdatesProject(null)}
        project={selectedUpdatesProject}
        onUpdatesRead={(projectId, newCount) => {
          setUnreadMap(prev => ({
            ...prev,
            [projectId]: newCount
          }));
        }}
      />

      {/* Project Credentials Modal */}
      <ProjectCredentialsModal
        isOpen={Boolean(selectedCredentialsProject)}
        onClose={() => setSelectedCredentialsProject(null)}
        project={selectedCredentialsProject}
        onCredentialsChange={handleCredentialsChange}
      />


      {/* Live Checklist Modal */}
      {isLiveChecklistOpen && selectedLiveProject && (
        <ProjectLiveChecklistModal
          projectObj={selectedLiveProject}
          onClose={() => {
            setIsLiveChecklistOpen(false);
            setSelectedLiveProject(null);
          }}
          onUpdated={(updatedProj) => {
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
    </div>
  );
};

export default ProjectsList;