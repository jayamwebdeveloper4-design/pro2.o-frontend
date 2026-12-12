import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import FormattedDateInput from '../../../components/FormattedDateInput';
import React, { useState, useEffect, useRef } from 'react';

import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';

import { useSelector } from 'react-redux';

import { useToast } from '../../../context/ToastContext';

import { formatDisplayDate, formatDateOnly } from '../../../utils/dateFormatter';
import { formatDisplayTime } from '../../../utils/TimeValidation';

import { useConfirmation } from '../../../context/ConfirmationContext';

import {
  getEmployees,
  createEmployee,
  updateEmployee,
  updateEmployeeStatus,
  updateEmployeePriorities,
  toggleEmployeeReplyAccess,
  deleteEmployee
} from '../../../api/employeeService';
import { getOtherTasks } from '../../../api/otherTaskService';

import { getDesignations } from '../../../api/designationService';
import { AdminNoticeReviewModal } from '../../../components/Notice';
import chatWebSocketService from '../../../api/chatWebSocketService';

const SearchableSelect = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  className = "",
  allowCustom = false,
  onCustomAdd = null,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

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
        const exactMatch = filteredOptions.find(opt => {
          const text = typeof opt === 'object' ? opt.name : opt;
          return text.toLowerCase() === search.toLowerCase();
        });
        handleSelect(exactMatch || filteredOptions[0]);
      } else if (allowCustom && search.trim()) {
        if (onCustomAdd) {
          onCustomAdd(search.trim());
        } else {
          onChange(search.trim());
        }
        setIsOpen(false);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setSearch(value || "");
      setHighlightedIndex(-1);
    }
  };

  const exactMatch = filteredOptions.some(opt => {
    const text = typeof opt === 'object' ? (opt.name || opt.position) : opt;
    return text.toLowerCase() === (search || "").trim().toLowerCase();
  });

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm pr-10 cursor-text"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center p-1 rounded-full hover:bg-surface-container transition-colors"
        >
          <span className="material-symbols-outlined text-[20px] transition-transform duration-200" style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}>
            keyboard_arrow_down
          </span>
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg max-h-60 overflow-y-auto scrollbar-thin py-1">
          {filteredOptions.length > 0 ? (
            <>
              {filteredOptions.map((option, idx) => {
                const text = typeof option === 'object' ? option.name : option;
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
                    <span className="flex items-center gap-2">
                      <span>{typeof option === 'object' ? (option.name || option.position) : option}</span>
                    </span>
                    {isSelected && (
                      <Icon name="check" size={16} className="text-primary" />
                    )}
                  </button>
                );
              })}
              {allowCustom && search.trim() && !exactMatch && (
                <button
                  type="button"
                  onClick={() => {
                    if (onCustomAdd) {
                      onCustomAdd(search.trim());
                    } else {
                      onChange(search.trim());
                    }
                    setIsOpen(false);
                  }}
                  className="w-full text-left px-4 py-2.5 text-sm text-primary font-bold hover:bg-primary/10 flex items-center gap-2 border-t border-outline-variant/10 bg-primary/5 transition-colors cursor-pointer"
                >
                  <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary flex-shrink-0">
                    <Icon name="add" size={14} />
                  </div>
                  <span className="truncate">Add New "{search.trim()}"</span>
                </button>
              )}
            </>
          ) : (
            allowCustom && search.trim() ? (
              <button
                type="button"
                onClick={() => {
                  if (onCustomAdd) {
                    onCustomAdd(search.trim());
                  } else {
                    onChange(search.trim());
                  }
                  setIsOpen(false);
                }}
                className="w-full text-left px-4 py-2.5 text-sm text-primary font-bold hover:bg-primary/10 flex items-center gap-2 bg-primary/5 transition-colors cursor-pointer"
              >
                <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary flex-shrink-0">
                  <Icon name="add" size={14} />
                </div>
                <span className="truncate">Add New "{search.trim()}"</span>
              </button>
            ) : (
              <div className="px-4 py-2 text-xs text-on-surface-variant/60 italic">
                No results found
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};

function Employees() {
  const toast = useToast();
  const navigate = useNavigate();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const isAdmin = user?.role === 'admin';
  const canViewEmployee = isAdmin || !!user?.permissions?.employees?.view;
  const canEdit = isAdmin || !!user?.permissions?.employees?.edit;
  const canDelete = isAdmin || !!user?.permissions?.employees?.delete;
  const canViewTimeLog = isAdmin || !!user?.permissions?.timeLog?.view || (user?.permissions?.timeLog === undefined && !!user?.permissions?.employees?.view);
  const canViewAttendance = isAdmin || !!user?.permissions?.attendance?.view || (user?.permissions?.attendance === undefined && !!user?.permissions?.employees?.view);
  const canViewLeave = isAdmin || !!user?.permissions?.leaveRequests?.view || !!user?.permissions?.leaveRequest?.view || (user?.permissions?.leaveRequests === undefined && !!user?.permissions?.employees?.view);
  const [employees, setEmployees] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [viewModalTab, setViewModalTab] = useState("personal");
  const [editingEmployee, setEditingEmployee] = useState(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [officeEmail, setOfficeEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showViewPassword, setShowViewPassword] = useState(false);
  const [gender, setGender] = useState('Male');
  const [dob, setDob] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [designationType, setDesignationType] = useState('');
  const [designation, setDesignation] = useState('');
  const [salary, setSalary] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [idProofFile, setIdProofFile] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("Active");
  const [formReplyAccess, setFormReplyAccess] = useState(false);
  const [employeeStatus, setEmployeeStatus] = useState('Active');
  const [relievedDate, setRelievedDate] = useState('');
  const [designations, setDesignations] = useState([]);
  const [increments, setIncrements] = useState([]);
  const [incrementAmount, setIncrementAmount] = useState('');
  const [incrementMonth, setIncrementMonth] = useState('');
  const [incrementYear, setIncrementYear] = useState(new Date().getFullYear().toString());
  const [isLoading, setIsLoading] = useState(true);

  // Helper to format position as stored "Rolename (Type)"
  const formatPositionWithRoleType = (pos, desList = designations) => {
    if (!pos) return '';
    if (pos.includes('(') && pos.includes(')')) return pos;
    const currentList = Array.isArray(desList) ? desList : (Array.isArray(designations) ? designations : []);
    if (currentList.length > 0) {
      const match = currentList.find(d => (typeof d === 'object' && d.position === pos) || d === pos);
      if (match && typeof match === 'object' && match.name) return match.name;
    }
    return pos;
  };

  // Projects Modal state
  const [isProjectsModalOpen, setIsProjectsModalOpen] = useState(false);
  const [projectEmployee, setProjectEmployee] = useState(null);
  const [updatingPriorityPid, setUpdatingPriorityPid] = useState(null);

  // Notice Review Modal state
  const [isNoticeReviewModalOpen, setIsNoticeReviewModalOpen] = useState(false);
  const [selectedNoticeReq, setSelectedNoticeReq] = useState(null);

  const handleOpenNoticeReviewModal = (noticeReq, emp) => {
    const rawReq = noticeReq || {
      _id: emp.noticePeriod?.noticeRequestId || emp.id || emp._id,
      status: emp.status === 'Notice Period' ? 'Approved' : 'Pending',
      noticeStartDate: emp.noticePeriod?.startDate,
      calculatedEndDate: emp.noticePeriod?.calculatedEndDate || emp.noticePeriod?.originalEndDate,
      reason: emp.noticePeriod?.reason || 'Notice period actively serving.'
    };
    const reqWithEmp = {
      ...rawReq,
      employeeName: emp.name,
      employeeId: rawReq.employeeId && typeof rawReq.employeeId === 'object'
        ? rawReq.employeeId
        : { _id: emp.id || emp._id, name: emp.name, photo: emp.photo, position: emp.position, email: emp.officeEmail || emp.email }
    };
    setSelectedNoticeReq(reqWithEmp);
    setIsNoticeReviewModalOpen(true);
  };

  const [employeeAccess, setEmployeeAccess] = useState([
    { name: "Module", canAdd: false, canEdit: false },
    { name: "Sub-Module", canAdd: false, canEdit: false },
    { name: "Task", canAdd: false, canEdit: false }
  ]);

  // Preview states
  const [photoPreview, setPhotoPreview] = useState('');
  const [proofPreview, setProofPreview] = useState('');
  const [proofPreviewType, setProofPreviewType] = useState('image'); // 'image' or 'pdf'

  const getFileURL = (pathStr) => {
    if (!pathStr) return '';
    if (pathStr.startsWith('http://') || pathStr.startsWith('https://')) return pathStr;
    const backendBase = (import.meta.env.VITE_IMAGE_URL).replace('/projectManagement/api', '');
    return `${backendBase}${pathStr}`;
  };

  const handleToggleReplyAccess = async (emp) => {
    const newStatus = !emp.replyAccess;
    try {
      setEmployees((prev) =>
        prev.map((e) => (e.id === emp.id ? { ...e, replyAccess: newStatus } : e))
      );
      const res = await toggleEmployeeReplyAccess(emp.id, newStatus);
      if (res && res.success) {
        toast.success(`Reply access for ${emp.name} turned ${newStatus ? 'ON' : 'OFF'}`);
      } else {
        setEmployees((prev) =>
          prev.map((e) => (e.id === emp.id ? { ...e, replyAccess: !newStatus } : e))
        );
        toast.error(res?.message || 'Failed to update reply access');
      }
    } catch (err) {
      setEmployees((prev) =>
        prev.map((e) => (e.id === emp.id ? { ...e, replyAccess: !newStatus } : e))
      );
      console.error('handleToggleReplyAccess error:', err);
      toast.error('Failed to update reply access');
    }
  };

  const getEmployeeLoginURL = (id) => {
    if (!id) return '';
    const origin = window.location.origin;
    const basename = (import.meta.env.BASE_URL || '/projectManagement').replace(/\/$/, '');
    return `${origin}${basename}/employee/${id}`;
  };

  // Helper: Format minutes into hrs string
  const formatMinutes = (minutes) => {
    if (!minutes || minutes <= 0) return "0 hrs";
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours === 0) return `${mins} min${mins !== 1 ? "s" : ""}`;
    if (mins === 0) return `${hours} hr${hours !== 1 ? "s" : ""}`;
    return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
  };

  const isCoordinatorEmp = (emp) => {
    if (!emp) return false;
    const dType = String(emp.designationType || emp.positionType || "").toLowerCase();
    const pos = String(emp.position || "").toLowerCase();
    return (
      dType.includes("coord") ||
      dType.includes("co-ord") ||
      pos.includes("coord") ||
      pos.includes("co-ord")
    );
  };

  const getOngoingTasksForCoordinator = (emp) => {
    if (!emp) return [];
    return Array.isArray(emp.ongoingtask) ? emp.ongoingtask : [];
  };

  const getOngoingProjectsForEmp = (employee) => {
    if (!employee) return [];
    const list = employee.ongoingProjects || employee.assignedProjects || employee.projects || [];
    if (!Array.isArray(list)) return [];

    const prioMap = {};
    if (employee.projectPriorities && Array.isArray(employee.projectPriorities)) {
      employee.projectPriorities.forEach(item => {
        const rawId = item.projectId?._id || item.projectId?.id || item.projectId;
        if (rawId) {
          prioMap[String(rawId)] = Number(item.priority);
        }
      });
    }

    return [...list].sort((a, b) => {
      const pA = prioMap[String(a.id || a._id)];
      const pB = prioMap[String(b.id || b._id)];
      const prioA = pA !== undefined ? pA : 999;
      const prioB = pB !== undefined ? pB : 999;
      return prioA - prioB;
    });
  };

  const handleOpenProjectsModal = async (empItem) => {
    if (isCoordinatorEmp(empItem)) {
      setProjectEmployee(empItem);
      setIsProjectsModalOpen(true);
      return;
    }

    // Load active other tasks for this employee
    let latestOtherTasks = empItem.otherTasks || [];
    try {
      const taskRes = await getOtherTasks({ assignedTo: empItem.id, limit: 100 });
      if (taskRes && taskRes.success && Array.isArray(taskRes.data)) {
        latestOtherTasks = taskRes.data.filter(
          (t) => (t.status || "").trim().toLowerCase() !== "completed"
        );
      }
    } catch (e) {
      // fallback to existing otherTasks
    }

    const ongoingProjects = getOngoingProjectsForEmp(empItem);
    const activeTasks = latestOtherTasks.filter(
      (t) => (t.status || "").trim().toLowerCase() !== "completed"
    );
    const ongoingIds = new Set([
      ...ongoingProjects.map((p) => String(p.id || p._id)),
      ...activeTasks.map((t) => String(t.id || t._id)),
    ]);

    // Clean up any completed or non-ongoing project / task priorities
    const rawList = empItem.projectPriorities || [];
    const filtered = rawList.filter((item) => {
      const pid = String(item.projectId?._id || item.projectId?.id || item.projectId || item.taskId || "");
      return ongoingIds.has(pid) && item.priority;
    });

    const hasOutdated =
      rawList.length !== filtered.length ||
      (() => {
        const seen = new Set();
        for (const it of filtered) {
          if (seen.has(Number(it.priority))) return true;
          seen.add(Number(it.priority));
        }
        return false;
      })();

    let sanitizedPriorities = filtered;
    if (hasOutdated) {
      filtered.sort((a, b) => Number(a.priority) - Number(b.priority));
      sanitizedPriorities = filtered.map((item, idx) => {
        const pid = String(item.projectId?._id || item.projectId?.id || item.projectId || item.taskId || "");
        const isTask = activeTasks.some((t) => String(t.id || t._id) === pid);
        return {
          projectId: pid,
          taskId: isTask ? pid : undefined,
          itemType: isTask ? "task" : "project",
          priority: idx + 1,
        };
      });

      const syncPriorities = async () => {
        try {
          return await updateEmployeePriorities(empItem.id, sanitizedPriorities, { isAutoSync: true });
        } catch {
          const formData = new FormData();
          formData.append("projectPriorities", JSON.stringify(sanitizedPriorities));
          formData.append("isAutoSync", "true");
          return await updateEmployee(empItem.id, formData);
        }
      };

      syncPriorities()
        .then((res) => {
          if (res?.success) {
            const saved = res.employee?.projectPriorities || sanitizedPriorities;
            setEmployees((prev) =>
              prev.map((e) =>
                String(e.id) === String(empItem.id)
                  ? { ...e, projectPriorities: saved, otherTasks: latestOtherTasks }
                  : e
              )
            );
          }
        })
        .catch((err) => console.error("Auto-sync clean projectPriorities error:", err));
    }

    setProjectEmployee({
      ...empItem,
      otherTasks: latestOtherTasks,
      projectPriorities: sanitizedPriorities,
    });
    setIsProjectsModalOpen(true);
  };

  const handleUpdateItemPriority = async (targetItem, newPriorityValue) => {
    if (!projectEmployee) return;
    const empId = projectEmployee.id;
    const itemId = String(targetItem.itemId || targetItem.id || targetItem._id);
    const itemType = targetItem.itemType || (targetItem.projectName || targetItem.modules ? "project" : "task");
    const itemName = targetItem.title || targetItem.name || targetItem.projectName || "Item";

    // All active ongoing projects + non-completed other tasks
    const empProjects = getOngoingProjectsForEmp(projectEmployee);
    const empOtherTasks = (projectEmployee.otherTasks || []).filter(
      (t) => (t.status || "").trim().toLowerCase() !== "completed"
    );
    const ongoingIds = new Set([
      ...empProjects.map((p) => String(p.id || p._id)),
      ...empOtherTasks.map((t) => String(t.id || t._id)),
    ]);

    // Current normalized active priorities
    const rawList = (projectEmployee.projectPriorities || []).filter((item) => {
      const pid = String(item.projectId?._id || item.projectId?.id || item.projectId || item.taskId || "");
      return ongoingIds.has(pid) && item.priority;
    });
    rawList.sort((a, b) => Number(a.priority) - Number(b.priority));

    const currentPrioItem = rawList.find((it) => {
      const pid = String(it.projectId?._id || it.projectId?.id || it.projectId || it.taskId || "");
      return pid === itemId;
    });
    const oldPriority = currentPrioItem ? Number(currentPrioItem.priority) : null;
    const targetPriority =
      newPriorityValue !== null &&
        newPriorityValue !== undefined &&
        newPriorityValue !== "" &&
        newPriorityValue !== "none"
        ? Number(newPriorityValue)
        : null;

    if (oldPriority === targetPriority) return;

    let updatedList = [];
    if (targetPriority === null) {
      // Remove priority from this item
      const remaining = rawList.filter((it) => {
        const pid = String(it.projectId?._id || it.projectId?.id || it.projectId || it.taskId || "");
        return pid !== itemId;
      });
      // Re-index remaining sequentially 1, 2, 3...
      updatedList = remaining.map((it, idx) => {
        const pid = String(it.projectId?._id || it.projectId?.id || it.projectId || it.taskId || "");
        const isTask = it.itemType === "task" || empOtherTasks.some((t) => String(t.id || t._id) === pid);
        return {
          projectId: pid,
          taskId: isTask ? pid : undefined,
          itemType: isTask ? "task" : "project",
          priority: idx + 1,
        };
      });
    } else {
      // Remove this item if already in the list
      const withoutCurrent = rawList.filter((it) => {
        const pid = String(it.projectId?._id || it.projectId?.id || it.projectId || it.taskId || "");
        return pid !== itemId;
      });

      // Insert at position targetPriority - 1
      const insertIndex = Math.max(0, Math.min(targetPriority - 1, withoutCurrent.length));
      withoutCurrent.splice(insertIndex, 0, {
        projectId: itemId,
        taskId: itemType === "task" ? itemId : undefined,
        itemType: itemType,
        priority: targetPriority,
      });

      // Re-index sequentially 1, 2, 3...
      updatedList = withoutCurrent.map((it, idx) => {
        const pid = String(it.projectId?._id || it.projectId?.id || it.projectId || it.taskId || "");
        const isTask = it.itemType === "task" || empOtherTasks.some((t) => String(t.id || t._id) === pid);
        return {
          projectId: pid,
          taskId: isTask ? pid : undefined,
          itemType: isTask ? "task" : "project",
          priority: idx + 1,
        };
      });
    }

    const prevPriorities = projectEmployee.projectPriorities || [];
    setUpdatingPriorityPid(itemId);

    // Optimistic local state update
    setProjectEmployee((prev) => (prev ? { ...prev, projectPriorities: updatedList } : prev));
    setEmployees((prev) =>
      prev.map((e) => (String(e.id) === String(empId) ? { ...e, projectPriorities: updatedList } : e))
    );
    if (selectedEmployee && String(selectedEmployee.id) === String(empId)) {
      setSelectedEmployee((prev) => (prev ? { ...prev, projectPriorities: updatedList } : prev));
    }

    try {
      const res = await updateEmployeePriorities(empId, updatedList, {
        changedProjectId: itemId,
        projectName: itemName,
        itemType: itemType,
        newPriority: targetPriority,
        oldPriority: oldPriority,
      });

      if (res && res.success) {
        const finalPriorities = res.employee?.projectPriorities || updatedList;
        setProjectEmployee((prev) => (prev ? { ...prev, projectPriorities: finalPriorities } : prev));
        setEmployees((prev) =>
          prev.map((e) => (String(e.id) === String(empId) ? { ...e, projectPriorities: finalPriorities } : e))
        );
        toast.success(
          targetPriority !== null
            ? `Priority #${targetPriority} assigned to "${itemName}"`
            : `Priority removed from "${itemName}"`
        );
      } else {
        // Rollback
        setProjectEmployee((prev) => (prev ? { ...prev, projectPriorities: prevPriorities } : prev));
        setEmployees((prev) =>
          prev.map((e) => (String(e.id) === String(empId) ? { ...e, projectPriorities: prevPriorities } : e))
        );
        toast.error(res?.message || "Failed to update priority");
      }
    } catch (err) {
      console.error("handleUpdateItemPriority error:", err);
      // Rollback
      setProjectEmployee((prev) => (prev ? { ...prev, projectPriorities: prevPriorities } : prev));
      setEmployees((prev) =>
        prev.map((e) => (String(e.id) === String(empId) ? { ...e, projectPriorities: prevPriorities } : e))
      );
      toast.error("Failed to update priority");
    } finally {
      setUpdatingPriorityPid(null);
    }
  };

  const handleUpdateProjectPriority = handleUpdateItemPriority;

  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [highlightedEmpId, setHighlightedEmpId] = useState(null);

  useEffect(() => {
    const initData = async () => {
      try {
        setIsLoading(true);
        const [desRes, empRes] = await Promise.all([
          getDesignations().catch(err => {
            console.error("fetchDesignationsList error:", err);
            return { success: false, designations: [] };
          }),
          getEmployees().catch(err => {
            console.error("fetchEmployees error:", err);
            toast.error("Failed to retrieve employees from server");
            return { success: false, employees: [] };
          })
        ]);

        let desList = [];
        if (desRes?.success && Array.isArray(desRes.designations) && desRes.designations.length > 0) {
          desList = desRes.designations.map(d => ({
            id: d._id || d.id,
            name: d.type ? `${d.position} (${d.type})` : d.position,
            position: d.position,
            type: d.type,
            positionType: d.positionType || 'Developer',
            salary: d.salary
          }));
          setDesignations(desList);
        }

        if (empRes?.success && Array.isArray(empRes.employees)) {
          const mapped = empRes.employees.map(emp => ({
            id: emp._id,
            name: emp.name,
            status: emp.status || 'Active',
            noticePeriod: emp.noticePeriod || null,
            relievedDate: emp.relievedDate || null,
            password: emp.plainPassword || '',
            joiningDate: emp.joiningDate,
            position: formatPositionWithRoleType(emp.position, desList),
            designationType: emp.designationType || '',
            phone: emp.phone,
            personalEmail: emp.personalEmail,
            officeEmail: emp.email,
            gender: emp.gender,
            dob: emp.dob,
            salary: emp.salary,
            address: emp.address,
            city: emp.city || '',
            state: emp.state || '',
            bankName: emp.bankName,
            accountNumber: emp.accountNumber,
            ifscCode: emp.ifscCode,
            photo: emp.photo,
            proof: emp.proof,
            increments: emp.increments || [],
            editAccess: emp.editAccess || [],
            projectPriorities: emp.projectPriorities || [],
            pendingLeaveRequests: emp.pendingLeaveRequests || 0,
            pendingTimeIntimations: emp.pendingTimeIntimations || 0,
            latestTimeIntimation: emp.latestTimeIntimation || null,
            noticeRequest: emp.noticeRequest || null,
            pendingNoticeRequest: emp.pendingNoticeRequest || (emp.noticeRequest?.status === 'Pending' ? emp.noticeRequest : null),
            replyAccess: Boolean(emp.replyAccess),
            ongoingProjects: emp.ongoingProjects || emp.assignedProjects || emp.projects || [],
            ongoingtask: emp.ongoingtask || [],
            otherTasks: emp.otherTasks || []
          }));
          setEmployees(mapped);
        }
      } catch (err) {
        console.error("initData error:", err);
      } finally {
        setIsLoading(false);
      }
    };
    initData();
  }, []);

  // Auto-open Ongoing Projects modal when navigated with ?openEmployeeProjects=id or ?employeeId=id
  useEffect(() => {
    const targetEmpId = searchParams.get('openEmployeeProjects') || searchParams.get('employeeId');
    if (targetEmpId && employees.length > 0) {
      const found = employees.find(
        (e) => String(e.id) === String(targetEmpId) || String(e._id) === String(targetEmpId) || (e.name && e.name.toLowerCase().trim() === targetEmpId.toLowerCase().trim())
      );
      if (found) {
        setHighlightedEmpId(String(found.id));
        handleOpenProjectsModal(found);
      }
    }
  }, [searchParams, location.search, employees]);

  const fetchEmployees = async (desList = designations) => {
    try {
      setIsLoading(true);
      const res = await getEmployees();
      if (res.success) {
        const mapped = res.employees.map(emp => ({
          id: emp._id,
          name: emp.name,
          status: emp.status || 'Active',
          noticePeriod: emp.noticePeriod || null,
          relievedDate: emp.relievedDate || null,
          password: emp.plainPassword || '',
          joiningDate: emp.joiningDate,
          position: formatPositionWithRoleType(emp.position, desList),
          designationType: emp.designationType || '',
          phone: emp.phone,
          personalEmail: emp.personalEmail,
          officeEmail: emp.email,
          gender: emp.gender,
          dob: emp.dob,
          salary: emp.salary,
          address: emp.address,
          city: emp.city || '',
          state: emp.state || '',
          bankName: emp.bankName,
          accountNumber: emp.accountNumber,
          ifscCode: emp.ifscCode,
          photo: emp.photo,
          proof: emp.proof,
          increments: emp.increments || [],
          editAccess: emp.editAccess || [],
          projectPriorities: emp.projectPriorities || [],
          pendingLeaveRequests: emp.pendingLeaveRequests || 0,
          pendingTimeIntimations: emp.pendingTimeIntimations || 0,
          latestTimeIntimation: emp.latestTimeIntimation || null,
          noticeRequest: emp.noticeRequest || null,
          pendingNoticeRequest: emp.pendingNoticeRequest || (emp.noticeRequest?.status === 'Pending' ? emp.noticeRequest : null),
          replyAccess: Boolean(emp.replyAccess),
          ongoingProjects: emp.ongoingProjects || emp.assignedProjects || emp.projects || [],
          ongoingtask: emp.ongoingtask || [],
          otherTasks: emp.otherTasks || []
        }));
        setEmployees(mapped);
      }
    } catch (err) {
      console.error("fetchEmployees error:", err);
      toast.error("Failed to retrieve employees from server");
    } finally {
      setIsLoading(false);
    }
  };

  // Real-time listener for incoming Resignation / Notice Period requests
  useEffect(() => {
    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (
        event?.type === 'new_notice_request' ||
        (event?.type === 'system_refresh' && event?.entity === 'notice_request')
      ) {
        if (event.employee?.name) {
          toast.info(`🔔 New Resignation Request submitted by ${event.employee.name}`);
        }
        fetchEmployees();
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [designations]);

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB limit

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('Please upload an image file (JPEG, PNG, WebP) for the photo');
        e.target.value = '';
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error('Photo size exceeds 5MB limit. Please upload an image smaller than 5MB.');
        e.target.value = '';
        return;
      }
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const clearPhotoSelection = () => {
    setPhotoFile(null);
    setPhotoPreview('');
  };

  const handleProofChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const isImage = file.type.startsWith('image/');
      const isPDF = file.type === 'application/pdf';
      if (!isImage && !isPDF) {
        toast.error('Please upload an image or a PDF file for ID proof');
        e.target.value = '';
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error('ID proof size exceeds 5MB limit. Please upload a file smaller than 5MB.');
        e.target.value = '';
        return;
      }
      setIdProofFile(file);
      setProofPreview(URL.createObjectURL(file));
      setProofPreviewType(isPDF ? 'pdf' : 'image');
    }
  };

  const clearProofSelection = () => {
    setIdProofFile(null);
    setProofPreview('');
    setProofPreviewType('image');
  };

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
      // e.g. "1 yr 6 months" or "2 yrs"
      const y = `${years} yr${years !== 1 ? 's' : ''}`;
      const m = months > 0 ? ` ${months} month${months !== 1 ? 's' : ''}` : '';
      return `${y}${m}`;
    } else if (months >= 1) {
      // e.g. "9 months 1 day"
      const m = `${months} month${months !== 1 ? 's' : ''}`;
      const d = days > 0 ? ` ${days} day${days !== 1 ? 's' : ''}` : '';
      return `${m}${d}`;
    } else {
      // e.g. "15 days"
      return `${days} day${days !== 1 ? 's' : ''}`;
    }
  };


  const getMaxDob = () => {
    const today = new Date();
    const year = today.getFullYear() - 18;
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const filteredDesignations = designations.filter(d => {
    if (!designationType || designationType === 'All') return true;
    const posType = typeof d === 'object' ? (d.positionType || 'Developer') : 'Developer';
    return posType === designationType;
  });

  const handleDesignationTypeChange = (newType) => {
    setDesignationType(newType);
    const isCoord = String(newType || "").toLowerCase().includes("coord") || String(newType || "").toLowerCase().includes("co-ord");
    setEmployeeAccess(prev => {
      const template = isCoord ? [
        { name: "Co-OrdinatorTask", canAdd: false, canEdit: false },
        { name: "Timesheet Manual", canAdd: false, canEdit: false }
      ] : [
        { name: "Module", canAdd: false, canEdit: false },
        { name: "Sub-Module", canAdd: false, canEdit: false },
        { name: "Task", canAdd: false, canEdit: false },
        { name: "Import Excel", canAdd: false, canEdit: false },
        { name: "Export Excel", canAdd: false, canEdit: false }
      ];
      return template.map(def => {
        const found = prev.find(p => p.name === def.name || (def.name === "Co-OrdinatorTask" && p.name === "Task"));
        return found ? { name: def.name, canAdd: Boolean(found.canAdd), canEdit: Boolean(found.canEdit) } : def;
      });
    });

    if (designation) {
      const desList = Array.isArray(designations) ? designations : [];
      const match = desList.find(d => (typeof d === 'object' ? d.name : d) === designation || (typeof d === 'object' && d.position === designation));
      if (match && typeof match === 'object' && match.positionType && match.positionType !== newType) {
        setDesignation('');
        setSalary('');
      }
    }
  };

  const handleDesignationChange = (val) => {
    const desList = Array.isArray(designations) ? designations : [];
    const matched = desList.find(d => {
      const text = typeof d === 'object' ? d.name : d;
      return text === val || (typeof d === 'object' && d.position === val);
    });
    if (matched && typeof matched === 'object') {
      const desName = matched.name || (matched.type ? `${matched.position} (${matched.type})` : matched.position) || val;
      setDesignation(desName);
      if (matched.positionType) {
        setDesignationType(matched.positionType);
      }
      if (matched.salary) {
        setSalary(matched.salary);
      }
    } else {
      setDesignation(val);
    }
  };

  const openAddModal = () => {
    setEditingEmployee(null);

    const savedDraft = localStorage.getItem('employee_form_draft');
    if (savedDraft) {
      try {
        const draft = JSON.parse(savedDraft);
        setFullName(draft.fullName || '');
        setPhone(draft.phone || '');
        setPersonalEmail(draft.personalEmail || '');
        setOfficeEmail(draft.officeEmail || '');
        setPassword(draft.password || '');
        setShowPassword(false);
        setGender(draft.gender || 'Male');
        setDob(draft.dob || '');
        setJoiningDate(draft.joiningDate || '');
        setDesignationType(draft.designationType || '');
        setDesignation(draft.designation || '');
        setSalary(draft.salary || '');
        setAddress(draft.address || '');
        setBankName(draft.bankName || '');
        setAccountNumber(draft.accountNumber || '');
        setIfscCode(draft.ifscCode || '');
        setPhotoFile(null);
        setIdProofFile(null);
        setPhotoPreview('');
        setProofPreview('');
        setProofPreviewType('image');
        setIncrements(draft.increments || []);
        setIncrementAmount('');
        setIncrementMonth('January');
        setIncrementYear(new Date().getFullYear().toString());
        setEmployeeAccess(draft.employeeAccess || [
          { name: "Module", canAdd: false, canEdit: false },
          { name: "Sub-Module", canAdd: false, canEdit: false },
          { name: "Task", canAdd: false, canEdit: false },
          { name: "Import Excel", canAdd: false, canEdit: false },
          { name: "Export Excel", canAdd: false, canEdit: false }
        ]);
        setFormReplyAccess(Boolean(draft.replyAccess));
        setIsModalOpen(true);
        return;
      } catch (e) {
        console.error("Error parsing saved draft:", e);
      }
    }

    setFullName('');
    setPhone('');
    setPersonalEmail('');
    setOfficeEmail('');
    setPassword('');
    setShowPassword(false);
    setGender('Male');
    setDob('');
    setJoiningDate('');
    setDesignationType('');
    setDesignation('');
    setSalary('');
    setAddress('');
    setBankName('');
    setAccountNumber('');
    setIfscCode('');
    setPhotoFile(null);
    setIdProofFile(null);
    setPhotoPreview('');
    setProofPreview('');
    setProofPreviewType('image');
    setIncrements([]);
    setIncrementAmount('');
    setIncrementMonth('January');
    setIncrementYear(new Date().getFullYear().toString());
    setEmployeeAccess([
      { name: "Module", canAdd: false, canEdit: false },
      { name: "Sub-Module", canAdd: false, canEdit: false },
      { name: "Task", canAdd: false, canEdit: false },
      { name: "Import Excel", canAdd: false, canEdit: false },
      { name: "Export Excel", canAdd: false, canEdit: false }
    ]);
    setFormReplyAccess(false);
    setEmployeeStatus('Active');
    setRelievedDate('');
    setIsModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingEmployee(emp);
    setFullName(emp.name);
    setPhone(emp.phone);
    setPersonalEmail(emp.personalEmail);
    setOfficeEmail(emp.officeEmail);
    setPassword(''); // Leave password blank on edit unless modifying
    setShowPassword(false);
    setGender(emp.gender);
    setDob(emp.dob);
    setJoiningDate(emp.joiningDate);
    const formattedDes = formatPositionWithRoleType(emp.position);
    setDesignation(formattedDes);
    const desMatch = (Array.isArray(designations) ? designations : []).find(d =>
      (typeof d === 'object' ? d.name : d) === formattedDes || (typeof d === 'object' && d.position === emp.position)
    );
    if (emp.designationType) {
      setDesignationType(emp.designationType);
    } else if (desMatch && typeof desMatch === 'object' && desMatch.positionType) {
      setDesignationType(desMatch.positionType);
    } else {
      setDesignationType('');
    }
    setSalary(emp.salary || '');
    setAddress(emp.address || '');
    setCity(emp.city || '');
    setState(emp.state || '');
    setBankName(emp.bankName || '');
    setAccountNumber(emp.accountNumber || '');
    setIfscCode(emp.ifscCode || '');
    setPhotoFile(null);
    setIdProofFile(null);
    setPhotoPreview(emp.photo ? getFileURL(emp.photo) : '');
    setProofPreview(emp.proof ? getFileURL(emp.proof) : '');
    setProofPreviewType(emp.proof && emp.proof.endsWith('.pdf') ? 'pdf' : 'image');
    setIncrements(emp.increments || []);
    setIncrementAmount('');
    setIncrementMonth('January');
    setIncrementYear(new Date().getFullYear().toString());

    // Initialize permission templates based on designationType (Developer vs Co-Ordinator)
    const isCoord = isCoordinatorEmp(emp);
    const defaultAcc = isCoord ? [
      { name: "Co-OrdinatorTask", canAdd: false, canEdit: false },
      { name: "Timesheet Manual", canAdd: false, canEdit: false }
    ] : [
      { name: "Module", canAdd: false, canEdit: false },
      { name: "Sub-Module", canAdd: false, canEdit: false },
      { name: "Task", canAdd: false, canEdit: false },
      { name: "Import Excel", canAdd: false, canEdit: false },
      { name: "Export Excel", canAdd: false, canEdit: false }
    ];
    const loadedAcc = emp.editAccess || [];
    const mergedAcc = defaultAcc.map(def => {
      const match = loadedAcc.find(l => {
        if (!l || !l.name) return false;
        if (l.name === def.name) return true;
        if (def.name === "Co-OrdinatorTask" && (l.name === "Task" || l.name === "CoordinatorTask")) return true;
        if (def.name.toLowerCase().includes("timesheet") && l.name.toLowerCase().includes("timesheet")) return true;
        return false;
      });
      return match ? { name: def.name, canAdd: !!match.canAdd, canEdit: !!match.canEdit } : def;
    });
    setEmployeeAccess(mergedAcc);
    setFormReplyAccess(Boolean(emp.replyAccess));
    setEmployeeStatus(emp.status || 'Active');
    setRelievedDate(
      emp.relievedDate
        ? emp.relievedDate.split('T')[0]
        : ((emp.status === 'Inactive' || emp.status === 'Relieved')
          ? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
          : '')
    );
    setIsModalOpen(true);
  };

  const openViewModal = (emp) => {
    setSelectedEmployee(emp);
    setViewModalTab("personal");
    setIsViewModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingEmployee(null);
  };

  const handleClearForm = () => {
    setFullName('');
    setPhone('');
    setPersonalEmail('');
    setOfficeEmail('');
    setPassword('');
    setShowPassword(false);
    setGender('Male');
    setDob('');
    setJoiningDate('');
    setDesignationType('');
    setDesignation('');
    setSalary('');
    setAddress('');
    setCity('');
    setState('');
    setFormReplyAccess(false);
    setBankName('');
    setAccountNumber('');
    setIfscCode('');
    setPhotoFile(null);
    setIdProofFile(null);
    setPhotoPreview('');
    setProofPreview('');
    setProofPreviewType('image');
    setIncrements([]);
    setIncrementAmount('');
    setIncrementMonth('January');
    setIncrementYear(new Date().getFullYear().toString());
    setEmployeeAccess([
      { name: "Module", canAdd: false, canEdit: false },
      { name: "Sub-Module", canAdd: false, canEdit: false },
      { name: "Task", canAdd: false, canEdit: false },
      { name: "Import Excel", canAdd: false, canEdit: false },
      { name: "Export Excel", canAdd: false, canEdit: false }
    ]);
    setEmployeeStatus('Active');
    setRelievedDate('');
    localStorage.removeItem('employee_form_draft');
    toast.success('Form cleared');
  };

  useEffect(() => {
    if (isModalOpen && !editingEmployee) {
      const draft = {
        fullName,
        phone,
        personalEmail,
        officeEmail,
        password,
        gender,
        dob,
        joiningDate,
        designationType,
        designation,
        salary,
        address,
        city,
        state,
        bankName,
        accountNumber,
        ifscCode,
        employeeAccess,
        increments
      };
      localStorage.setItem('employee_form_draft', JSON.stringify(draft));
    }
  }, [
    isModalOpen,
    editingEmployee,
    fullName,
    phone,
    personalEmail,
    officeEmail,
    password,
    gender,
    dob,
    joiningDate,
    designationType,
    designation,
    salary,
    address,
    city,
    state,
    bankName,
    accountNumber,
    ifscCode,
    employeeAccess,
    increments
  ]);

  const closeViewModal = () => {
    setIsViewModalOpen(false);
    setSelectedEmployee(null);
    setShowViewPassword(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !phone || !personalEmail || !officeEmail || !dob || !joiningDate || !designationType) {
      toast.error('Please fill in all required fields');
      return;
    }

    // Validate personal email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(personalEmail.trim())) {
      toast.error('Please enter a valid personal email');
      return;
    }

    // Validate comma-separated office emails
    const officeEmailsList = officeEmail.split(',').map(e => e.trim()).filter(Boolean);
    if (officeEmailsList.length === 0) {
      toast.error('Please enter at least one office email');
      return;
    }
    const invalidOfficeEmail = officeEmailsList.find(e => !emailRegex.test(e));
    if (invalidOfficeEmail) {
      toast.error(`Invalid office email format: "${invalidOfficeEmail}"`);
      return;
    }

    // Age validation (18+)
    const birthDate = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    if (age < 18) {
      toast.error('Employee must be at least 18 years old');
      return;
    }

    try {
      const formData = new FormData();
      formData.append('name', fullName.trim());
      formData.append('phone', phone);
      formData.append('personalEmail', personalEmail);
      formData.append('email', officeEmail);
      formData.append('gender', gender);
      formData.append('dob', dob);
      formData.append('joiningDate', joiningDate);
      formData.append('position', designation);
      formData.append('designationType', designationType);
      formData.append('salary', salary);
      formData.append('address', address);
      formData.append('city', city);
      formData.append('state', state);
      formData.append('bankName', bankName);
      formData.append('accountNumber', accountNumber);
      formData.append('ifscCode', ifscCode);
      formData.append('increments', JSON.stringify(increments));
      formData.append('editAccess', JSON.stringify(employeeAccess));
      formData.append('replyAccess', formReplyAccess);
      if (editingEmployee) {
        formData.append('status', employeeStatus);
        if (employeeStatus === 'Inactive' || employeeStatus === 'Relieved') {
          formData.append('relievedDate', relievedDate || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
        } else if (employeeStatus === 'Active') {
          formData.append('relievedDate', '');
        }
      }

      if (password && password.trim() !== '') {
        formData.append('password', password);
      }

      if (photoFile) {
        formData.append('photo', photoFile);
      }
      if (idProofFile) {
        formData.append('proof', idProofFile);
      }

      if (editingEmployee) {
        const empId = editingEmployee.id || editingEmployee._id;
        const res = await updateEmployee(empId, formData);
        if (res.success) {
          toast.success('Employee details updated successfully');
          fetchEmployees();
          closeModal();
        }
      } else {
        const res = await createEmployee(formData);
        if (res.success) {
          toast.success('Employee created successfully');
          localStorage.removeItem('employee_form_draft');
          fetchEmployees();
          closeModal();
        }
      }
    } catch (err) {
      console.error("handleSubmit error:", err);
      toast.error(err.response?.data?.message || 'Failed to save employee record');
    }
  };

  const handleDelete = (id) => {
    const emp = employees.find(e => e.id === id);
    confirm({
      title: "Delete Employee",
      message: `Are you sure you want to delete employee "${emp?.name || 'this employee'}"? This will permanently remove their profile.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteEmployee(id);
          if (res.success) {
            setEmployees(prev => prev.filter(emp => emp.id !== id));
            toast.success('Employee removed successfully');
          }
        } catch (err) {
          console.error("handleDelete error:", err);
          toast.error('Failed to delete employee profile');
        }
      }
    });
  };

  // Direct toggle employee status handler
  const handleToggleStatus = (empItem, targetStatus) => {
    const currentStatus = empItem.status || 'Active';
    const nextStatus = targetStatus || (currentStatus === 'Inactive' ? 'Active' : 'Inactive');
    const isActivating = nextStatus === 'Active';

    confirm({
      title: isActivating ? 'Activate Employee' : 'Deactivate Employee',
      message: isActivating
        ? `Are you sure you want to activate "${empItem.name}"? They will regain access to log into the employee portal.`
        : `Are you sure you want to mark "${empItem.name}" as Inactive? They will be blocked from logging in until reactivated.`,
      confirmText: isActivating ? 'Make Active' : 'Make Inactive',
      type: isActivating ? 'primary' : 'danger',
      onConfirm: async () => {
        try {
          const res = await updateEmployeeStatus(empItem.id, nextStatus);
          if (res && res.success) {
            setEmployees(prev => prev.map(e => e.id === empItem.id ? { ...e, status: nextStatus } : e));
            toast.success(`Employee "${empItem.name}" is now ${nextStatus}`);
          } else {
            toast.error(res?.message || 'Failed to update employee status');
          }
        } catch (err) {
          console.error("Error updating status:", err);
          toast.error(err.response?.data?.message || 'Failed to update employee status');
        }
      }
    });
  };

  // Filter employee list
  const filteredEmployees = employees.filter((emp) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      (emp.name && emp.name.toLowerCase().includes(term)) ||
      (emp.position && emp.position.toLowerCase().includes(term));

    if (!matchesSearch) return false;

    if (statusFilter !== 'All') {
      const empStatus = emp.status || 'Active';
      if (statusFilter === 'Active' && empStatus !== 'Active' && empStatus !== 'Notice Period') return false;
      if (statusFilter === 'Inactive' && empStatus !== 'Inactive' && empStatus !== 'Relieved') return false;
    }

    return true;
  });

  const activeCount = employees.filter(e => {
    const s = e.status || 'Active';
    return s === 'Active' || s === 'Notice Period';
  }).length;
  const inactiveCount = employees.filter(e => {
    const s = e.status || 'Active';
    return s === 'Inactive' || s === 'Relieved';
  }).length;


  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Employee List</h2>
            <FrequentlyAccessedStar
              name="Employees"
              path="/admin/employees"
              icon="list_alt"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">Add, update, and manage employee profiles and portals.</p>
        </div>
        {canEdit ? (
          <button
            onClick={openAddModal}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
          >
            <Icon name="person_add" size={18} />
            Add Employee
          </button>
        ) : (
          <button
            disabled
            className="px-6 py-2.5 bg-slate-200 text-slate-400 rounded-lg font-bold text-label-md opacity-60 cursor-not-allowed flex items-center gap-2"
            title="No permission to add employee"
          >
            <Icon name="person_add" size={18} />
            Add Employee
          </button>
        )}
      </div>

      {/* Search and Status Filters */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'Active', label: `Active (${activeCount})` },
            { key: 'Inactive', label: `Inactive (${inactiveCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${statusFilter === tab.key
                ? 'bg-primary text-on-primary shadow-sm'
                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container border border-outline-variant/20'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-[320px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Employee..."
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

      {/* Table section */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-14">
                  S.No.
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-16">
                  Photo
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Name
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Role
                </th>

                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                  Projects / Tasks
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                  Time Log
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                  Attendance
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                  Leave Request
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={9}
                  message="Loading employees..."
                  subMessage="Fetching team profiles, roles, and records."
                  icon="badge"
                />
              ) : filteredEmployees.length > 0 ? (
                filteredEmployees.map((item, index) => (
                  <tr
                    key={item.id}
                    className={`transition-colors ${highlightedEmpId === String(item.id)
                      ? 'bg-amber-50/80 ring-2 ring-amber-400/80 shadow-xs'
                      : 'hover:bg-surface-container-lowest/50'
                      }`}
                  >
                    {/* ID */}
                    <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant">
                      {index + 1}
                    </td>

                    {/* Photo */}
                    <td className="py-2.5 px-4">
                      {item.photo ? (
                        <img
                          src={getFileURL(item.photo)}
                          alt={item.name}
                          className="w-8 h-8 rounded object-cover border border-outline-variant/30"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                          {item.name.charAt(0)}
                        </div>
                      )}
                    </td>

                    {/* Name */}
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-on-surface text-sm">
                          {item.name}
                        </span>
                        {item.pendingNoticeRequest && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenNoticeReviewModal(item.pendingNoticeRequest, item);
                            }}
                            className="px-2.5 py-0.5 text-[10px] font-bold bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-full inline-flex items-center gap-1 shadow-sm hover:scale-105 active:scale-95 transition-all cursor-pointer animate-pulse"
                            title="Notice Request Received - Click to Review (Accept / Reject)"
                          >
                            <Icon name="event_repeat" size={12} className="text-white" />
                            <span>Notice Request</span>
                          </button>
                        )}
                        {item.status === 'Notice Period' && !item.pendingNoticeRequest && (() => {
                          const lastDateVal = item.noticePeriod?.calculatedEndDate || item.noticePeriod?.originalEndDate;
                          let daysLeft = null;
                          if (lastDateVal) {
                            const endD = new Date(lastDateVal);
                            const nowD = new Date();
                            if (!isNaN(endD.getTime())) {
                              endD.setHours(23, 59, 59, 999);
                              nowD.setHours(0, 0, 0, 0);
                              daysLeft = Math.ceil((endD - nowD) / (1000 * 60 * 60 * 24));
                            }
                          }
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenNoticeReviewModal(item.noticeRequest, item);
                              }}
                              className="px-2 py-0.5 text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 rounded-full inline-flex items-center gap-1 shadow-2xs hover:bg-purple-100 transition-colors cursor-pointer"
                              title={`Serving Notice Period - Last Day: ${formatDateOnly(lastDateVal) || '—'}. Click to View/Manage.`}
                            >
                              <Icon name="hourglass_top" size={11} className="text-purple-600" />
                              <span>
                                Notice Period
                                {daysLeft !== null && daysLeft > 0 ? ` (${daysLeft}d left)` : daysLeft === 0 ? ' (Today)' : ''}
                              </span>
                            </button>
                          );
                        })()}
                        {(item.status === 'Inactive' || item.status === 'Relieved') && statusFilter === 'All' && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 rounded-full inline-flex items-center gap-1 shadow-2xs" title="Inactive Account">
                            <Icon name="cancel" size={11} className="text-rose-600" />
                            Inactive
                          </span>
                        )}
                        {item.status !== 'Inactive' && item.status !== 'Relieved' && item.pendingTimeIntimations > 0 && (
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenProjectsModal(item);
                            }}
                            className="px-1.5 py-0.5 text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 rounded-full flex items-center gap-1 cursor-pointer shadow-2xs hover:bg-amber-200 transition-colors animate-pulse"
                            title={`Low task time reminder: ${item.latestTimeIntimation?.remainingHours !== undefined ? formatDisplayTime(item.latestTimeIntimation.remainingHours, 'Hours') : '≤4 hrs'} remaining. Click to view ongoing ${isCoordinatorEmp(item) ? 'tasks' : 'projects'}.`}
                          >
                            <Icon name="alarm" size={12} className="text-amber-700" />
                            {item.latestTimeIntimation?.remainingHours !== undefined
                              ? `${formatDisplayTime(item.latestTimeIntimation.remainingHours, 'Hours')} left`
                              : '≤4 hrs left'}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Position */}
                    <td className="py-2.5 px-4">
                      <div className="text-on-surface-variant text-sm">
                        {formatPositionWithRoleType(item.position)}
                      </div>
                    </td>

                    {/* Projects / Tasks Column */}
                    <td className="py-2.5 px-4 text-center">
                      {(() => {
                        const isCoord = isCoordinatorEmp(item);
                        if (isCoord) {
                          const empTasks = getOngoingTasksForCoordinator(item);
                          return (
                            <button
                              onClick={() => handleOpenProjectsModal(item)}
                              className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer mx-auto ${empTasks.length > 0
                                ? 'bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200 shadow-xs'
                                : 'bg-surface-container-low text-on-surface-variant/60 hover:bg-surface-container border border-outline-variant/30'
                                }`}
                              title={`View Ongoing Tasks (${empTasks.length})`}
                            >
                              <Icon name="assignment" size={18} />
                              {empTasks.length > 0 && (
                                <span className="ml-1 text-[11px] font-extrabold bg-teal-200/80 text-teal-900 px-1.5 py-0.2 rounded-full">
                                  {empTasks.length}
                                </span>
                              )}
                            </button>
                          );
                        }

                        const empProjects = getOngoingProjectsForEmp(item);
                        const empOtherTasks = (item.otherTasks || []).filter(
                          (t) => (t.status || "").trim().toLowerCase() !== "completed"
                        );
                        const totalOngoingCount = empProjects.length + empOtherTasks.length;

                        return (
                          <button
                            onClick={() => handleOpenProjectsModal(item)}
                            className={`p-1.5 rounded-lg transition-all flex items-center justify-center cursor-pointer mx-auto ${totalOngoingCount > 0
                              ? 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 shadow-xs'
                              : 'bg-surface-container-low text-on-surface-variant/60 hover:bg-surface-container border border-outline-variant/30'
                              }`}
                            title={`View Ongoing Projects & Tasks (${totalOngoingCount})`}
                          >
                            <Icon name="work" size={18} />
                            {totalOngoingCount > 0 && (
                              <span className="ml-1 text-[11px] font-extrabold bg-amber-200/80 text-amber-900 px-1.5 py-0.2 rounded-full">
                                {totalOngoingCount}
                              </span>
                            )}
                          </button>
                        );
                      })()}
                    </td>

                    {/* Time Log */}
                    <td className="py-2.5 px-4 text-center">
                      <button
                        disabled={!canViewTimeLog}
                        onClick={() => {
                          if (canViewTimeLog) {
                            navigate(`/admin/employees/${item.id}`);
                          }
                        }}
                        className={`p-1.5 rounded-lg transition-colors flex items-center justify-center mx-auto ${canViewTimeLog
                          ? 'hover:bg-purple-50 text-purple-600 cursor-pointer'
                          : 'text-purple-300 opacity-40 cursor-not-allowed bg-slate-50'
                          }`}
                        title={canViewTimeLog ? "View Time Log" : "No permission to view Time Log"}
                      >
                        <Icon name="schedule" size={18} />
                      </button>
                    </td>

                    {/* Attendance */}
                    <td className="py-2.5 px-4 text-center">
                      <button
                        disabled={!canViewAttendance}
                        onClick={() => {
                          if (canViewAttendance) {
                            navigate(`/admin/employees/${item.id}/attendance`);
                          }
                        }}
                        className={`p-1.5 rounded-lg transition-colors flex items-center justify-center mx-auto ${canViewAttendance
                          ? 'hover:bg-blue-50 text-blue-600 cursor-pointer'
                          : 'text-blue-300 opacity-40 cursor-not-allowed bg-slate-50'
                          }`}
                        title={canViewAttendance ? "View Attendance" : "No permission to view Attendance"}
                      >
                        <Icon name="calendar_month" size={18} />
                      </button>
                    </td>

                    {/* Leave Request */}
                    <td className="py-2.5 px-4 text-center">
                      <button
                        disabled={!canViewLeave}
                        onClick={() => {
                          if (canViewLeave) {
                            navigate(`/admin/employees/${item.id}/leave`);
                          }
                        }}
                        className={`p-1.5 rounded-lg transition-colors flex items-center justify-center mx-auto ${!canViewLeave
                          ? 'text-emerald-300 opacity-40 cursor-not-allowed bg-slate-50 border border-slate-200'
                          : item.pendingLeaveRequests > 0
                            ? 'bg-red-50 text-red-600 hover:bg-red-100 animate-pulse border border-red-200 font-bold cursor-pointer'
                            : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200 cursor-pointer'
                          }`}
                        title={
                          !canViewLeave
                            ? "No permission to view Leave Requests"
                            : item.pendingLeaveRequests > 0
                              ? `${item.pendingLeaveRequests} Pending Requests`
                              : "No Leave Requests"
                        }
                      >
                        <Icon name="event_busy" size={18} />
                        {item.pendingLeaveRequests > 0 && canViewLeave && (
                          <span className="ml-1 text-[11px] font-extrabold">{item.pendingLeaveRequests}</span>
                        )}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 px-4 text-center">
                      <div className="flex justify-center gap-1">
                        {/* Message / Chat with Employee */}
                        <button
                          onClick={() => navigate(`/admin/employee-requests?employeeId=${item.id}`)}
                          className="p-1.5 text-on-secondary-container hover:text-[#00a884] hover:bg-[#e7fce3] rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                          title={`Message ${item.name}`}
                        >
                          <Icon name="forum" size={18} />
                        </button>

                        <button
                          onClick={() => {
                            const url = getEmployeeLoginURL(item.id);
                            navigator.clipboard.writeText(url);
                            toast.success(`Login URL for ${item.name} copied to clipboard!`);
                          }}
                          className="p-1.5 text-on-secondary-container hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                          title="Copy Generated Login URL"
                        >
                          <Icon name="link" size={18} />
                        </button>
                        {canViewEmployee ? (
                          <button
                            onClick={() => navigate(`/admin/employees/${item.id}`)}
                            className="p-1.5 text-on-secondary-container hover:text-blue-600 hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="View Profile"
                          >
                            <Icon name="visibility" size={18} />
                          </button>
                        ) : (
                          <button
                            disabled
                            className="p-1.5 text-slate-300 opacity-40 cursor-not-allowed rounded-lg flex items-center justify-center"
                            title="No permission to view employee profile"
                          >
                            <Icon name="visibility" size={18} />
                          </button>
                        )}

                        {canEdit ? (
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Edit"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                        ) : (
                          <button
                            disabled
                            className="p-1.5 text-slate-300 opacity-40 cursor-not-allowed rounded-lg flex items-center justify-center"
                            title="No permission to edit employee"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                        )}

                        {canDelete ? (
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Delete"
                          >
                            <Icon name="delete" size={18} />
                          </button>
                        ) : (
                          <button
                            disabled
                            className="p-1.5 text-slate-300 opacity-40 cursor-not-allowed rounded-lg flex items-center justify-center"
                            title="No permission to delete employee"
                          >
                            <Icon name="delete" size={18} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="10"
                    className="py-6 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No employees found. Click "Add Employee" to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pop-up Add / Edit Form Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop */}
          <div className="fixed inset-0 bg-black/50" onClick={closeModal} />

          {/* Form Container */}
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[700px] overflow-hidden relative z-10 my-8 animate-toast-in border border-outline-variant/30 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <h3 className="text-title-md font-bold text-on-surface">
                {editingEmployee ? 'Edit Employee Details' : 'Add Employee'}
              </h3>
              <div className="flex items-center gap-3">
                {!editingEmployee && (
                  <button
                    type="button"
                    onClick={handleClearForm}
                    className="text-xs font-semibold text-error hover:bg-error/10 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 border border-error/20"
                  >
                    <Icon name="delete_sweep" size={16} />
                    Clear Form
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                {/* Full Name */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="fullName">
                    Full Name <span className="text-primary">*</span>
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="Enter full name"
                    required
                  />
                </div>

                {/* Phone */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="phone">
                    Phone <span className="text-primary">*</span>
                  </label>
                  <input
                    id="phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="Enter phone number"
                    required
                  />
                </div>

                {/* Personal Email */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="personalEmail">
                    Personal Email <span className="text-primary">*</span>
                  </label>
                  <input
                    id="personalEmail"
                    type="email"
                    value={personalEmail}
                    onChange={(e) => setPersonalEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="personal@email.com"
                    required
                  />
                </div>

                {/* Office Email */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="officeEmail">
                    Office Email <span className="text-primary">*</span>
                  </label>
                  <input
                    id="officeEmail"
                    type="text"
                    value={officeEmail}
                    onChange={(e) => setOfficeEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="e.g. alex@jayamweb.com, alex.backup@jayamweb.com"
                    required
                  />
                  <p className="text-[11px] text-on-surface-variant/70">
                    You can enter multiple emails separated by commas. Notifications and login will support all entered emails.
                  </p>
                </div>

                {/* Gender */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563] block">
                    Gender <span className="text-primary">*</span>
                  </label>
                  <div className="flex gap-4 pt-2">
                    <label className="flex items-center gap-2 text-sm font-medium text-on-surface-variant cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value="Male"
                        checked={gender === 'Male'}
                        onChange={() => setGender('Male')}
                        className="text-primary focus:ring-primary"
                      />
                      Male
                    </label>
                    <label className="flex items-center gap-2 text-sm font-medium text-on-surface-variant cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value="Female"
                        checked={gender === 'Female'}
                        onChange={() => setGender('Female')}
                        className="text-primary focus:ring-primary"
                      />
                      Female
                    </label>
                    <label className="flex items-center gap-2 text-sm font-medium text-on-surface-variant cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        value="Other"
                        checked={gender === 'Other'}
                        onChange={() => setGender('Other')}
                        className="text-primary focus:ring-primary"
                      />
                      Other
                    </label>
                  </div>
                </div>

                {/* Date of Birth */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="dob">
                    Date of Birth <span className="text-primary">*</span>
                  </label>
                  <FormattedDateInput
                    id="dob"
                    value={dob}
                    onChange={(val) => setDob(val)}
                    max={getMaxDob()}
                    className="h-10"
                    required
                  />
                </div>

                {/* Joining Date */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="joiningDate">
                    Joining Date <span className="text-primary">*</span>
                  </label>
                  <FormattedDateInput
                    id="joiningDate"
                    value={joiningDate}
                    onChange={(val) => setJoiningDate(val)}
                    className="h-10"
                    required
                  />
                </div>

                {/* Designation Type */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="designationType">
                    Designation Type <span className="text-primary">*</span>
                  </label>
                  <div className="relative">
                    <select
                      id="designationType"
                      value={designationType}
                      onChange={(e) => handleDesignationTypeChange(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm appearance-none cursor-pointer"
                    >
                      <option value="" disabled>Select Type</option>
                      <option value="Developer">Developer</option>
                      <option value="Co-Ordinator">Co-Ordinator</option>
                    </select>
                    <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                  </div>
                </div>

                {/* Designation */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="designation">
                    Designation <span className="text-primary">*</span>
                  </label>
                  <SearchableSelect
                    id="designation"
                    value={designation}
                    onChange={handleDesignationChange}
                    options={filteredDesignations}
                    placeholder="Search or select designation..."
                    allowCustom={true}
                  />
                </div>

                {/* Salary */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="salary">
                    Salary
                  </label>
                  <input
                    id="salary"
                    type="text"
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="Enter salary"
                  />
                </div>

                {/* Address */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="address">
                    Address
                  </label>
                  <textarea
                    id="address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm min-h-[85px]"
                    placeholder="Enter full address"
                  />
                </div>

                {/* City */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="city">
                    City
                  </label>
                  <input
                    id="city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="Enter city"
                  />
                </div>

                {/* State */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="state">
                    State
                  </label>
                  <input
                    id="state"
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="Enter state"
                  />
                </div>

                {/* Bank Name */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="bankName">
                    Bank Name
                  </label>
                  <input
                    id="bankName"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="Enter bank name"
                  />
                </div>

                {/* Account Number */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="accountNumber">
                    Account Number
                  </label>
                  <input
                    id="accountNumber"
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="Enter account number"
                  />
                </div>

                {/* IFSC Code */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="ifscCode">
                    IFSC Code
                  </label>
                  <input
                    id="ifscCode"
                    type="text"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:ring-2 focus:ring-primary focus:outline-none transition-all text-sm"
                    placeholder="e.g. SBIN0001234"
                  />
                </div>

              </div>

              {/* File Uploads Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                {/* Upload Photo */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563] block">
                    Upload Photo
                  </label>
                  <div className="flex border border-outline-variant/30 rounded-lg overflow-hidden bg-surface-container-low text-sm items-center h-10">
                    <label className="px-3 bg-surface-container border-r border-outline-variant/30 h-full flex items-center font-bold text-on-surface-variant cursor-pointer hover:bg-surface-container-high transition-colors">
                      Choose File
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        style={{ display: 'none' }}
                      />
                    </label>
                    <span className="px-3 text-on-surface-variant truncate font-medium">
                      {photoFile ? photoFile.name : (editingEmployee && editingEmployee.photo ? 'Existing Photo' : 'No file chosen')}
                    </span>
                  </div>
                  <p className="text-[10px] text-on-surface-variant/70">Supported formats: jpg, jpeg, png, webp (Max 5MB).</p>

                  {/* Photo Preview */}
                  {photoPreview && (
                    <div className="mt-2 relative inline-block">
                      <img
                        src={photoPreview}
                        alt="Photo Preview"
                        className="w-20 h-20 object-cover rounded-lg border border-outline-variant/30"
                      />
                      <button
                        type="button"
                        onClick={clearPhotoSelection}
                        className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 flex items-center justify-center hover:bg-red-600 cursor-pointer flex-shrink-0"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Upload ID Proof */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563] block">
                    Upload ID Proof
                  </label>
                  <div className="flex border border-outline-variant/30 rounded-lg overflow-hidden bg-surface-container-low text-sm items-center h-10">
                    <label className="px-3 bg-surface-container border-r border-outline-variant/30 h-full flex items-center font-bold text-on-surface-variant cursor-pointer hover:bg-surface-container-high transition-colors">
                      Choose File
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={handleProofChange}
                        style={{ display: 'none' }}
                      />
                    </label>
                    <span className="px-3 text-on-surface-variant truncate font-medium">
                      {idProofFile ? idProofFile.name : (editingEmployee && editingEmployee.proof ? 'Existing Proof' : 'No file chosen')}
                    </span>
                  </div>
                  <p className="text-[10px] text-on-surface-variant/70">Supported formats: pdf, jpg, jpeg, png, webp (Max 5MB).</p>

                  {/* Proof Preview */}
                  {proofPreview && (
                    <div className="mt-2 relative inline-block">
                      {proofPreviewType === 'pdf' ? (
                        <div className="flex items-center gap-2 px-3 py-2 border border-outline-variant/30 rounded-lg bg-surface-container-low">
                          <Icon name="picture_as_pdf" className="text-red-500" />
                          <span className="text-xs text-on-surface font-semibold truncate max-w-[150px]">{idProofFile ? idProofFile.name : 'PDF Proof'}</span>
                          {proofPreview.startsWith('http') && (
                            <a
                              href={proofPreview}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-primary font-bold hover:underline"
                            >
                              View PDF
                            </a>
                          )}
                        </div>
                      ) : (
                        <img
                          src={proofPreview}
                          alt="Proof Preview"
                          className="w-20 h-20 object-cover rounded-lg border border-outline-variant/30"
                        />
                      )}
                      <button
                        type="button"
                        onClick={clearProofSelection}
                        className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 flex items-center justify-center hover:bg-red-600 cursor-pointer flex-shrink-0"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  )}
                </div>

              </div>

              {/* Increments Section (Only for Edit, or always since user wants input box and defaults 0) */}
              <div className="border-t border-outline-variant/20 pt-4 mt-4 space-y-3">
                <h4 className="font-bold text-sm text-primary uppercase tracking-wide">Manage Increments</h4>

                {/* Add Increment Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/20">
                  <div className="space-y-1">
                    <label className="font-semibold text-xs text-[#4b5563]" htmlFor="incAmount">Increment Amount</label>
                    <input
                      id="incAmount"
                      type="number"
                      placeholder="e.g. 2000"
                      value={incrementAmount}
                      onChange={(e) => setIncrementAmount(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-outline-variant/30 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-xs text-[#4b5563]" htmlFor="incMonth">Month</label>
                    <select
                      id="incMonth"
                      value={incrementMonth}
                      onChange={(e) => setIncrementMonth(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-outline-variant/30 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      {["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-xs text-[#4b5563]" htmlFor="incYear">Year</label>
                    <input
                      id="incYear"
                      type="number"
                      value={incrementYear}
                      onChange={(e) => setIncrementYear(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-outline-variant/30 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!incrementAmount || isNaN(Number(incrementAmount)) || Number(incrementAmount) <= 0) {
                        toast.error("Please enter a valid increment amount");
                        return;
                      }
                      const newInc = {
                        amount: Number(incrementAmount),
                        month: incrementMonth,
                        year: incrementYear || new Date().getFullYear().toString()
                      };
                      setIncrements(prev => [...prev, newInc]);
                      setIncrementAmount('');
                    }}
                    className="px-3 py-2 bg-primary text-white rounded text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Icon name="add" size={16} />
                    Add Increment
                  </button>
                </div>

                {/* Increments List */}
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-on-surface-variant/70 uppercase">Increments History ({increments.length})</span>
                  {increments.length > 0 ? (
                    <div className="max-h-36 overflow-y-auto border border-outline-variant/20 rounded divide-y divide-outline-variant/10">
                      {increments.map((inc, index) => (
                        <div key={index} className="flex justify-between items-center px-3 py-2 bg-surface-container-low text-xs">
                          <span className="font-semibold text-on-surface">₹{inc.amount}</span>
                          <span className="text-on-surface-variant font-medium">{inc.month} {inc.year}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setIncrements(prev => prev.filter((_, idx) => idx !== index));
                            }}
                            className="text-red-500 hover:text-red-700 flex items-center justify-center p-0.5 rounded hover:bg-surface-container"
                          >
                            <Icon name="delete" size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-on-surface-variant/50 italic p-2 bg-surface-container-low border border-outline-variant/20 rounded">No increments added yet. Increment amount defaults to 0.</p>
                  )}
                </div>
              </div>

              {/* Request Reply Access Toggle */}
              <div className="border-t border-outline-variant/20 pt-4 mt-4">
                <div className="flex items-center justify-between p-3.5 bg-surface-container-low rounded-xl border border-outline-variant/20">
                  <div className="space-y-0.5 pr-4">
                    <label className="font-bold text-sm text-on-surface flex items-center gap-1.5 cursor-pointer" htmlFor="formReplyAccessToggle">
                      <Icon name="reply" size={18} className={formReplyAccess ? "text-primary" : "text-on-surface-variant"} />
                      <span>Request Reply Access</span>
                    </label>
                    <p className="text-xs text-on-surface-variant/80">
                      When turned ON, this employee is permitted to reply to requests/messages sent by Admin. (Default: OFF)
                    </p>
                  </div>
                  <button
                    type="button"
                    id="formReplyAccessToggle"
                    onClick={() => setFormReplyAccess(prev => !prev)}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${formReplyAccess ? 'bg-primary' : 'bg-surface-container-highest'
                      }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${formReplyAccess ? 'translate-x-5' : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>
              </div>

              {/* Employee Status Selection (Only for Edit Employee) */}
              {editingEmployee && (
                <div className="border-t border-outline-variant/20 pt-4 mt-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-surface-container-low rounded-xl border border-outline-variant/20 gap-3">
                    <div className="space-y-0.5 pr-4 flex-1">
                      <label className="font-bold text-sm text-on-surface flex items-center gap-1.5 cursor-pointer" htmlFor="formEmployeeStatusSelect">
                        <Icon name="verified_user" size={18} className={employeeStatus === 'Active' ? 'text-emerald-600' : 'text-rose-600'} />
                        <span>Employee Status</span>
                      </label>
                      <p className="text-xs text-on-surface-variant/80">
                        Set account status. Inactive accounts cannot log into the employee portal.
                      </p>
                    </div>
                    <div className="relative min-w-[170px]">
                      <select
                        id="formEmployeeStatusSelect"
                        value={employeeStatus}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEmployeeStatus(val);
                          if ((val === 'Inactive' || val === 'Relieved') && !relievedDate) {
                            setRelievedDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
                          } else if (val === 'Active') {
                            setRelievedDate('');
                          }
                        }}
                        className={`w-full px-3 py-2 border rounded-lg font-bold text-xs focus:outline-none focus:ring-2 focus:ring-primary transition-all appearance-none cursor-pointer pr-8 ${employeeStatus === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : employeeStatus === 'Inactive'
                            ? 'bg-rose-50 text-rose-700 border-rose-300'
                            : 'bg-purple-50 text-purple-700 border-purple-300'
                          }`}
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                        {editingEmployee?.status === 'Notice Period' && (
                          <option value="Notice Period">Notice Period</option>
                        )}
                        {editingEmployee?.status === 'Relieved' && (
                          <option value="Relieved">Relieved</option>
                        )}
                      </select>
                      <Icon name="keyboard_arrow_down" size={18} className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                    </div>
                  </div>

                  {/* Relieving Date Input when Inactive or Relieved */}
                  {(employeeStatus === 'Inactive' || employeeStatus === 'Relieved') && (
                    <div className="p-3.5 bg-rose-50/60 rounded-xl border border-rose-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
                      <div className="space-y-0.5 pr-2 flex-1">
                        <label className="font-bold text-xs text-rose-900 flex items-center gap-1.5 cursor-pointer" htmlFor="relievedDate">
                          <Icon name="event_busy" size={16} className="text-rose-600" />
                          <span>Relieving Date <span className="text-rose-600">*</span></span>
                        </label>
                        <p className="text-[11px] text-rose-700/80">
                          Attendance for this inactive employee will be calculated up to this date for admin.
                        </p>
                      </div>
                      <div className="min-w-[170px]">
                        <FormattedDateInput
                          id="relievedDate"
                          value={relievedDate}
                          onChange={(val) => setRelievedDate(val)}
                          className="h-10 bg-white"
                          required
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20 flex-shrink-0">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10"
                >
                  {editingEmployee ? 'Update' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Read-Only Profile View Modal */}
      {isViewModalOpen && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop */}
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={closeViewModal} />

          {/* Modal Container */}
          <div className="bg-white rounded-2xl shadow-2xl border border-outline-variant/30 w-full max-w-[650px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 animate-toast-in">
            {/* Top Header: Employee Photo, Name & Designation */}
            <div className="px-6 py-5 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-emerald-500/10 via-primary/5 to-transparent flex-shrink-0">
              <div className="flex items-center gap-4">
                {selectedEmployee.photo ? (
                  <img
                    src={getFileURL(selectedEmployee.photo)}
                    alt={selectedEmployee.name}
                    className="w-14 h-14 rounded-xl object-cover border-2 border-primary shadow-md"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-extrabold text-2xl border-2 border-primary/20 shadow-xs">
                    {selectedEmployee.name.charAt(0)}
                  </div>
                )}
                <div>
                  <h3 className="text-title-lg font-extrabold text-on-surface flex items-center gap-2">
                    {selectedEmployee.name}
                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-2.5 py-0.5 rounded-full font-bold">
                      {calculateExperience(selectedEmployee.joiningDate)}
                    </span>
                  </h3>
                  <p className="text-on-surface-variant font-medium">{formatPositionWithRoleType(selectedEmployee.position)}</p>
                </div>
              </div>
              <button
                onClick={closeViewModal}
                className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={22} />
              </button>
            </div>

            {/* 5 Tab Navigation Buttons */}
            <div className="flex items-center border-b border-outline-variant/20 bg-surface-container-low/60 px-4 pt-2 flex-shrink-0 gap-1 overflow-x-auto">
              {[
                { id: "personal", label: "Personal Details", icon: "person" },
                { id: "bank", label: "Bank Details", icon: "account_balance" },
                { id: "salary", label: "Salary & Increments", icon: "payments" },
                {
                  id: "projects",
                  label: isCoordinatorEmp(selectedEmployee) ? "Assigned Tasks" : "Assigned Projects",
                  icon: isCoordinatorEmp(selectedEmployee) ? "assignment" : "work",
                },
                { id: "documents", label: "ID Proof & Documents", icon: "description" },
              ].map((tab) => {
                const isActive = viewModalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewModalTab(tab.id)}
                    className={`py-2.5 px-3.5 text-xs font-bold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer rounded-t-lg ${isActive
                      ? "border-primary text-primary bg-white shadow-xs"
                      : "border-transparent text-on-surface-variant/70 hover:text-on-surface hover:bg-surface-container"
                      }`}
                  >
                    <Icon name={tab.icon} size={17} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Panel Content (Only active tab content is displayed) */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {/* TAB 1: PERSONAL DETAILS */}
              {viewModalTab === "personal" && (
                <div className="space-y-4 animate-toast-in">
                  <div className="grid grid-cols-2 gap-y-4 gap-x-6">
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Phone</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm">{selectedEmployee.phone || '—'}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Gender</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm">{selectedEmployee.gender || '—'}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Date of Birth</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm">{formatDisplayDate(selectedEmployee.dob)}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Joining Date</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm">{formatDisplayDate(selectedEmployee.joiningDate)}</span>
                    </div>
                    {(selectedEmployee.status === 'Inactive' || selectedEmployee.status === 'Relieved' || selectedEmployee.relievedDate) && (
                      <div>
                        <span className="block text-[11px] font-extrabold text-rose-700 uppercase tracking-wider">Relieving Date</span>
                        <span className="text-rose-800 font-bold text-xs sm:text-sm">{formatDisplayDate(selectedEmployee.relievedDate) || '—'}</span>
                      </div>
                    )}
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Personal Email</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm truncate block" title={selectedEmployee.personalEmail}>
                        {selectedEmployee.personalEmail || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Office Email</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm truncate block" title={selectedEmployee.officeEmail}>
                        {selectedEmployee.officeEmail || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">City</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm">{selectedEmployee.city || '—'}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">State</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm">{selectedEmployee.state || '—'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Address</span>
                      <span className="text-on-surface font-bold text-xs sm:text-sm leading-relaxed">{selectedEmployee.address || '—'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="block text-[11px] font-extrabold text-on-surface-variant/70 uppercase tracking-wider">Login Password</span>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-on-surface font-mono font-bold text-xs sm:text-sm bg-surface-container-low px-3 py-1.5 rounded-lg border border-outline-variant/20">
                          {showViewPassword ? (selectedEmployee.password || 'N/A') : '••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowViewPassword(!showViewPassword)}
                          className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container transition-colors flex items-center justify-center cursor-pointer border border-outline-variant/30"
                          title={showViewPassword ? "Hide Password" : "Show Password"}
                        >
                          <Icon name={showViewPassword ? 'visibility_off' : 'visibility'} size={18} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200/80 space-y-2 mt-2">
                    <span className="block text-[11px] font-extrabold text-emerald-800 uppercase tracking-wider">
                      Generated Employee Login URL
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={getEmployeeLoginURL(selectedEmployee.id)}
                        className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-lg text-xs font-mono text-emerald-950 font-bold focus:outline-none select-all shadow-2xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const url = getEmployeeLoginURL(selectedEmployee.id);
                          navigator.clipboard.writeText(url);
                          toast.success("Login URL copied to clipboard!");
                        }}
                        className="px-3.5 py-2 bg-emerald-700 text-white text-xs font-bold rounded-lg hover:bg-emerald-800 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
                        title="Copy Login Link"
                      >
                        <Icon name="content_copy" size={15} />
                        Copy Link
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: BANK DETAILS */}
              {viewModalTab === "bank" && (
                <div className="space-y-4 animate-toast-in">
                  <div className="p-5 bg-surface-container-low border border-outline-variant/30 rounded-2xl space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="block text-[11px] text-on-surface-variant/70 font-extrabold uppercase tracking-wider">Bank Name</span>
                        <span className="text-on-surface font-extrabold text-base block mt-0.5">{selectedEmployee.bankName || '—'}</span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-on-surface-variant/70 font-extrabold uppercase tracking-wider">IFSC Code</span>
                        <span className="text-on-surface font-extrabold text-base block mt-0.5 font-mono">{selectedEmployee.ifscCode || '—'}</span>
                      </div>
                      <div className="col-span-2 pt-2 border-t border-outline-variant/15">
                        <span className="block text-[11px] text-on-surface-variant/70 font-extrabold uppercase tracking-wider">Account Number</span>
                        <span className="text-on-surface font-mono font-extrabold text-base block mt-0.5">{selectedEmployee.accountNumber || '—'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SALARY & INCREMENTS */}
              {viewModalTab === "salary" && (
                <div className="space-y-4 animate-toast-in">
                  <div className="p-4 bg-emerald-50/60 border border-emerald-200/80 rounded-xl flex items-center justify-between shadow-2xs">
                    <div>
                      <span className="block text-[11px] font-extrabold text-emerald-800 uppercase tracking-wider">Current Salary</span>
                      <span className="text-2xl font-black text-emerald-700">
                        ₹{selectedEmployee.increments && selectedEmployee.increments.length > 0
                          ? selectedEmployee.increments[selectedEmployee.increments.length - 1].amount
                          : (selectedEmployee.salary || '0')}
                      </span>
                    </div>
                    <div className="w-12 h-12 rounded-xl bg-emerald-100/70 flex items-center justify-center text-emerald-700">
                      <Icon name="payments" size={28} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h5 className="font-extrabold text-on-surface text-xs uppercase tracking-wider text-on-surface-variant">Salary Increments History</h5>
                    {selectedEmployee.increments && selectedEmployee.increments.length > 0 ? (
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {selectedEmployee.increments.map((inc, index) => (
                          <div key={index} className="flex justify-between items-center bg-surface-container-low p-3 rounded-xl border border-outline-variant/20 text-xs">
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                                <Icon name="trending_up" size={16} />
                              </div>
                              <span className="font-extrabold text-emerald-800 text-sm">₹{inc.amount}</span>
                            </div>
                            <span className="text-on-surface-variant font-bold bg-white px-2.5 py-1 rounded-md border border-outline-variant/20">{inc.month} {inc.year}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-on-surface-variant/60 italic py-6 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">No salary increments history recorded.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: ASSIGNED PROJECTS / TASKS */}
              {viewModalTab === "projects" && (
                isCoordinatorEmp(selectedEmployee) ? (
                  <div className="space-y-3 animate-toast-in">
                    <div className="flex items-center justify-between">
                      <h5 className="font-extrabold text-on-surface text-xs uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                        <Icon name="assignment" size={16} />
                        Ongoing Tasks ({getOngoingTasksForCoordinator(selectedEmployee).length})
                      </h5>
                    </div>
                    {(() => {
                      const empTasks = getOngoingTasksForCoordinator(selectedEmployee);
                      if (empTasks.length === 0) {
                        return (
                          <p className="text-xs text-on-surface-variant/60 italic py-8 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">
                            No ongoing tasks currently assigned to this coordinator.
                          </p>
                        );
                      }
                      return (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {empTasks.map((task) => {
                            const statusColor =
                              task.status === "In Progress"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : task.status === "Pending"
                                  ? "bg-orange-50 text-orange-700 border-orange-200"
                                  : task.status === "On Hold"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-gray-100 text-gray-700 border-gray-300";

                            const estDisplay =
                              task.estimatedMinutes > 0
                                ? formatMinutes(task.estimatedMinutes)
                                : task.taskTime
                                  ? `${task.taskTime} ${task.timeType || "Hours"}`
                                  : "—";

                            return (
                              <div
                                key={task._id}
                                onClick={() => {
                                  closeViewModal();
                                  navigate(`/admin/coordinator-tasks`);
                                }}
                                className="flex items-center justify-between p-3.5 bg-surface-container-low hover:bg-primary/5 hover:border-primary/40 border border-outline-variant/20 rounded-xl cursor-pointer transition-all group shadow-2xs"
                              >
                                <div className="min-w-0 flex-1 pr-2">
                                  <span className="font-extrabold text-xs sm:text-sm text-on-surface group-hover:text-primary transition-colors truncate block">
                                    {task.title}
                                  </span>
                                  <span className="text-[11px] font-semibold text-on-surface-variant/70 truncate block mt-0.5">
                                    Est: {estDisplay} {task.createdAt ? `• ${formatDisplayDate(task.createdAt)}` : ""}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${statusColor}`}>
                                    {task.status || "Not Started"}
                                  </span>
                                  <Icon
                                    name="arrow_forward"
                                    size={16}
                                    className="text-on-surface-variant group-hover:text-primary transition-transform group-hover:translate-x-0.5"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="space-y-3 animate-toast-in">
                    <div className="flex items-center justify-between">
                      <h5 className="font-extrabold text-on-surface text-xs uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                        <Icon name="work" size={16} />
                        Ongoing Projects ({getOngoingProjectsForEmp(selectedEmployee).length})
                      </h5>
                    </div>
                    {(() => {
                      const empProjects = getOngoingProjectsForEmp(selectedEmployee);
                      if (empProjects.length === 0) {
                        return <p className="text-xs text-on-surface-variant/60 italic py-8 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">No ongoing projects currently assigned to this employee.</p>;
                      }
                      return (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {empProjects.map(proj => (
                            <div
                              key={proj.id}
                              onClick={() => {
                                const empName = selectedEmployee?.name || '';
                                navigate(`/admin/projects/${proj.id}?tab=submodules${empName ? `&employee=${encodeURIComponent(empName)}` : ''}`, {
                                  state: { tab: 'submodules', employee: empName }
                                });
                              }}
                              className="flex items-center justify-between p-3.5 bg-surface-container-low hover:bg-primary/5 hover:border-primary/40 border border-outline-variant/20 rounded-xl cursor-pointer transition-all group shadow-2xs"
                            >
                              <div className="min-w-0 flex-1 pr-2">
                                <span className="font-extrabold text-xs sm:text-sm text-on-surface group-hover:text-primary transition-colors truncate block">
                                  {proj.name}
                                </span>
                                <span className="text-[11px] font-semibold text-on-surface-variant/70 truncate block mt-0.5">
                                  {proj.client ? `${proj.client} • ` : ''}{proj.type || 'General'}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${(proj.employeeStatus || proj.status) === 'In Progress'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : (proj.employeeStatus || proj.status) === 'On Hold'
                                    ? 'bg-orange-50 text-orange-700 border border-orange-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                  }`}>
                                  {proj.employeeStatus || proj.status}
                                </span>
                                <Icon name="arrow_forward" size={16} className="text-on-surface-variant group-hover:text-primary transition-transform group-hover:translate-x-0.5" />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )
              )}

              {/* TAB 5: ID PROOF & DOCUMENTS */}
              {viewModalTab === "documents" && (
                <div className="space-y-4 animate-toast-in">
                  {selectedEmployee.proof ? (
                    <div className="p-5 bg-surface-container-low border border-outline-variant/30 rounded-2xl space-y-3">
                      <span className="block text-[11px] text-on-surface-variant/70 font-extrabold uppercase tracking-wider">ID Proof Document</span>
                      <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border border-outline-variant/20 shadow-2xs">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center flex-shrink-0">
                            {selectedEmployee.proof.endsWith('.pdf') ? (
                              <Icon name="picture_as_pdf" size={24} className="text-red-500" />
                            ) : (
                              <Icon name="image" size={24} className="text-blue-500" />
                            )}
                          </div>
                          <span className="text-xs font-extrabold text-on-surface truncate">
                            {selectedEmployee.name}_ID_Proof
                          </span>
                        </div>
                        <a
                          href={getFileURL(selectedEmployee.proof)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
                        >
                          <Icon name="open_in_new" size={15} />
                          View / Download
                        </a>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-on-surface-variant/60 italic py-8 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">No ID proof document uploaded for this employee.</p>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-outline-variant/20 flex justify-end flex-shrink-0 bg-surface-container-low/40">
              <button
                onClick={closeViewModal}
                className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-xs shadow-primary/20"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Ongoing Projects Dedicated Modal ────────────────────────────────────── */}
      {isProjectsModalOpen && projectEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => {
              setIsProjectsModalOpen(false);
              setProjectEmployee(null);
            }}
          />

          {/* Modal Container */}
          <div className="bg-white rounded-2xl shadow-2xl border border-outline-variant/30 w-full max-w-[600px] max-h-[85vh] flex flex-col overflow-hidden relative z-10 animate-toast-in">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-lowest">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${isCoordinatorEmp(projectEmployee)
                  ? 'bg-teal-50 border-teal-200 text-teal-700'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
                  }`}>
                  <Icon name={isCoordinatorEmp(projectEmployee) ? "assignment" : "work"} size={22} />
                </div>
                <div>
                  <h3 className="text-title-md font-extrabold text-on-surface leading-tight">
                    {isCoordinatorEmp(projectEmployee) ? "Ongoing Tasks" : "Ongoing Projects & Tasks"}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Assigned to <span className="font-bold text-primary">{projectEmployee.name}</span>
                    {isCoordinatorEmp(projectEmployee) && (
                      <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                        Coordinator
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsProjectsModalOpen(false);
                  setProjectEmployee(null);
                }}
                className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-full transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-3">
              {/* Employee Low-Time Intimation Banner if present */}
              {projectEmployee.status !== 'Inactive' && projectEmployee.status !== 'Relieved' && projectEmployee.latestTimeIntimation && (
                <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-3 text-amber-900 shadow-2xs mb-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-200/60 flex items-center justify-center text-amber-800 flex-shrink-0 mt-0.5">
                    <Icon name="alarm" size={18} />
                  </div>
                  <div className="text-xs flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-amber-950 text-xs">
                        ⚠️ Low Task Time Intimation Received
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200 text-amber-900 border border-amber-300">
                        {formatDisplayTime(projectEmployee.latestTimeIntimation.remainingHours, 'Hours')} remaining
                      </span>
                    </div>
                    {projectEmployee.latestTimeIntimation.message && (
                      <p className="text-amber-900 mt-1 italic bg-white/70 p-2 rounded-lg border border-amber-200/60">
                        "{projectEmployee.latestTimeIntimation.message}"
                      </p>
                    )}
                    <span className="text-[10px] text-amber-800/70 mt-1 block">
                      Sent at {new Date(projectEmployee.latestTimeIntimation.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(projectEmployee.latestTimeIntimation.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              )}

              {isCoordinatorEmp(projectEmployee) ? (
                (() => {
                  const empTasks = getOngoingTasksForCoordinator(projectEmployee);
                  if (empTasks.length === 0) {
                    return (
                      <div className="py-12 text-center">
                        <div className="w-12 h-12 rounded-full bg-surface-container mx-auto flex items-center justify-center text-on-surface-variant/40 mb-3">
                          <Icon name="assignment" size={24} />
                        </div>
                        <h4 className="text-sm font-bold text-on-surface mb-1">No Ongoing Tasks</h4>
                        <p className="text-xs text-on-surface-variant">
                          {projectEmployee.name} has no ongoing coordinator tasks assigned at this time.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {empTasks.map((task) => {
                        const statusColor =
                          task.status === "In Progress"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : task.status === "Pending"
                              ? "bg-orange-50 text-orange-700 border-orange-200"
                              : task.status === "On Hold"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-gray-100 text-gray-700 border-gray-300";

                        const estDisplay =
                          task.estimatedMinutes > 0
                            ? formatMinutes(task.estimatedMinutes)
                            : task.taskTime
                              ? `${task.taskTime} ${task.timeType || "Hours"}`
                              : "—";

                        const actDisplay =
                          task.actualMinutes > 0
                            ? formatMinutes(task.actualMinutes)
                            : "—";

                        return (
                          <div
                            key={task._id}
                            className="p-4 rounded-xl border border-outline-variant/30 hover:border-teal-500/50 hover:shadow-md bg-surface-container-lowest transition-all group"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <h4
                                    onClick={() => {
                                      setIsProjectsModalOpen(false);
                                      setProjectEmployee(null);
                                      navigate(`/admin/coordinator-tasks`);
                                    }}
                                    className="font-extrabold text-sm text-on-surface group-hover:text-primary transition-colors flex items-center gap-1.5 truncate cursor-pointer"
                                  >
                                    {task.title}
                                    <Icon
                                      name="open_in_new"
                                      size={14}
                                      className="opacity-0 group-hover:opacity-100 transition-opacity text-primary flex-shrink-0"
                                    />
                                  </h4>
                                </div>
                                {task.description && (
                                  <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
                                    {task.description}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusColor}`}
                                >
                                  {task.status || "Not Started"}
                                </span>
                              </div>
                            </div>

                            {/* Dates & Quick Stats */}
                            <div className="mt-3 pt-3 border-t border-outline-variant/20 flex flex-wrap items-center justify-between text-xs text-on-surface-variant gap-2">
                              <div className="flex items-center gap-3 font-medium">
                                <span className="flex items-center gap-1">
                                  <Icon name="timer" size={14} className="text-on-surface-variant/70" />
                                  <span>Est: <strong className="text-on-surface">{estDisplay}</strong></span>
                                </span>
                                {actDisplay !== "—" && (
                                  <span className="flex items-center gap-1">
                                    <Icon name="schedule" size={14} className="text-teal-600" />
                                    <span>Act: <strong className="text-teal-700">{actDisplay}</strong></span>
                                  </span>
                                )}
                                {task.createdAt && (
                                  <span className="flex items-center gap-1 text-[11px] text-on-surface-variant/70">
                                    <Icon name="calendar_today" size={13} />
                                    {formatDisplayDate(task.createdAt)}
                                  </span>
                                )}
                              </div>
                              <span
                                onClick={() => {
                                  setIsProjectsModalOpen(false);
                                  setProjectEmployee(null);
                                  navigate(`/admin/coordinator-tasks`);
                                }}
                                className="text-primary font-bold flex items-center gap-1 group-hover:underline cursor-pointer"
                              >
                                View in Coordinator Tasks
                                <Icon name="arrow_forward" size={14} />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : (
                (() => {
                  const empProjects = getOngoingProjectsForEmp(projectEmployee).map((p) => ({
                    ...p,
                    itemType: "project",
                    itemId: String(p.id || p._id),
                    title: p.name || p.projectName || "Unnamed Project",
                    subtitle: p.client ? `${p.client} • ${p.type || "General"}` : (p.type || "General"),
                    status: p.employeeStatus || p.status || "Not Started",
                    startDate: p.startDate,
                    endDate: p.endDate,
                  }));

                  const empOtherTasks = (projectEmployee.otherTasks || [])
                    .filter((t) => (t.status || "").trim().toLowerCase() !== "completed")
                    .map((t) => ({
                      ...t,
                      itemType: "task",
                      itemId: String(t.id || t._id),
                      title: t.title || "Untitled Task",
                      subtitle: t.description ? (t.description.length > 70 ? `${t.description.slice(0, 70)}...` : t.description) : "Other Task",
                      status: t.status || "Not Started",
                      createdAt: t.createdAt,
                      estimatedMinutes: t.estimatedMinutes,
                      actualMinutes: t.actualMinutes,
                      taskTime: t.taskTime,
                      timeType: t.timeType,
                    }));

                  const combinedItems = [...empProjects, ...empOtherTasks];

                  if (combinedItems.length === 0) {
                    return (
                      <div className="py-12 text-center">
                        <div className="w-12 h-12 rounded-full bg-surface-container mx-auto flex items-center justify-center text-on-surface-variant/40 mb-3">
                          <Icon name="folder_off" size={24} />
                        </div>
                        <h4 className="text-sm font-bold text-on-surface mb-1">No Ongoing Projects or Tasks</h4>
                        <p className="text-xs text-on-surface-variant">
                          {projectEmployee.name} has no ongoing projects or other tasks assigned at this time.
                        </p>
                      </div>
                    );
                  }

                  const ongoingIds = new Set(combinedItems.map((item) => item.itemId));

                  // Filter priorities to ONLY active ongoing items and ensure unique sequential ranks
                  const rawPriorities = (projectEmployee.projectPriorities || []).filter((item) => {
                    const pid = String(item.projectId?._id || item.projectId?.id || item.projectId || item.taskId || "");
                    return ongoingIds.has(pid) && item.priority;
                  });
                  rawPriorities.sort((a, b) => Number(a.priority) - Number(b.priority));

                  const normalizedPriorities = rawPriorities.map((item, index) => ({
                    projectId: String(item.projectId?._id || item.projectId?.id || item.projectId || item.taskId || ""),
                    itemType: item.itemType || (empOtherTasks.some((t) => t.itemId === String(item.projectId?._id || item.projectId || item.taskId)) ? "task" : "project"),
                    priority: index + 1,
                  }));

                  const activePrioMap = {};
                  normalizedPriorities.forEach((item) => {
                    activePrioMap[String(item.projectId)] = item.priority;
                  });

                  // Sort items: prioritized first by rank, then unprioritized (projects first, then tasks)
                  const sortedItems = [...combinedItems].sort((a, b) => {
                    const pA = activePrioMap[a.itemId] ?? 9999;
                    const pB = activePrioMap[b.itemId] ?? 9999;
                    if (pA !== pB) return pA - pB;
                    if (a.itemType !== b.itemType) return a.itemType === "project" ? -1 : 1;
                    return 0;
                  });

                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between px-1 text-xs text-on-surface-variant/80 pb-0.5">
                        <span className="flex items-center gap-1.5 font-medium text-[11px]">
                          <Icon name="info" size={14} className="text-primary flex-shrink-0" />
                          <span>Assign priorities to order projects and tasks. Priority #1 appears first in the employee's dashboard.</span>
                        </span>
                        <span className="text-[11px] font-bold text-on-surface-variant/70 flex-shrink-0 ml-2">
                          {normalizedPriorities.length} / {combinedItems.length} prioritized
                        </span>
                      </div>

                      {sortedItems.map((item) => {
                        const itemId = item.itemId;
                        const currentPrio = activePrioMap[itemId] ?? null;
                        const isTask = item.itemType === "task";

                        const estDisplay = isTask
                          ? (item.estimatedMinutes > 0
                              ? formatMinutes(item.estimatedMinutes)
                              : item.taskTime
                                ? `${item.taskTime} ${item.timeType || "Hours"}`
                                : "—")
                          : null;
                        const actDisplay = isTask
                          ? (item.actualMinutes > 0 ? formatMinutes(item.actualMinutes) : "—")
                          : null;

                        return (
                          <div
                            key={itemId}
                            className={`p-4 rounded-xl border transition-all group bg-surface-container-lowest ${
                              isTask
                                ? "border-purple-200/60 hover:border-purple-400 hover:shadow-md"
                                : "border-outline-variant/30 hover:border-primary/50 hover:shadow-md"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {/* Interactive Priority Selector & Quick Reorder */}
                                  <div className="flex items-center gap-1.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                                    <div className="relative inline-flex items-center">
                                      <select
                                        value={currentPrio !== null ? String(currentPrio) : "none"}
                                        disabled={updatingPriorityPid === itemId}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          handleUpdateItemPriority(item, val === "none" ? null : Number(val));
                                        }}
                                        className={`appearance-none font-bold text-xs rounded-lg pl-2.5 pr-6 py-1 cursor-pointer transition-all border outline-none focus:ring-2 focus:ring-primary/40 shadow-2xs ${
                                          currentPrio !== null
                                            ? currentPrio === 1
                                              ? "bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 hover:border-emerald-400 font-black"
                                              : "bg-primary/10 text-primary border-primary/30 hover:bg-primary/15 hover:border-primary/50 font-bold"
                                            : "bg-surface-container-high text-on-surface-variant/80 border-outline-variant/40 hover:bg-surface-container hover:text-on-surface font-semibold"
                                        } ${updatingPriorityPid === itemId ? "opacity-60 pointer-events-none" : ""}`}
                                        title={`Change priority for this ${isTask ? "task" : "project"}`}
                                      >
                                        <option value="none">No Priority</option>
                                        {Array.from({ length: combinedItems.length }, (_, i) => i + 1).map((num) => (
                                          <option key={num} value={num}>
                                            Priority #{num}
                                          </option>
                                        ))}
                                      </select>
                                      <div className="pointer-events-none absolute right-1.5 flex items-center text-on-surface-variant">
                                        {updatingPriorityPid === itemId ? (
                                          <span className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                        ) : (
                                          <Icon name="expand_more" size={15} />
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Type Badge */}
                                  {isTask ? (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-purple-50 text-purple-700 border border-purple-200 inline-flex items-center gap-1">
                                      <Icon name="assignment" size={11} />
                                      Other Task
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1">
                                      <Icon name="work" size={11} />
                                      Project
                                    </span>
                                  )}

                                  <h4
                                    onClick={() => {
                                      setIsProjectsModalOpen(false);
                                      const empName = projectEmployee?.name || "";
                                      setProjectEmployee(null);
                                      if (isTask) {
                                        navigate(`/admin/other-tasks`);
                                      } else {
                                        navigate(`/admin/projects/${item.id || item._id}?tab=submodules${empName ? `&employee=${encodeURIComponent(empName)}` : ""}`, {
                                          state: { tab: "submodules", employee: empName },
                                        });
                                      }
                                    }}
                                    className="font-extrabold text-sm text-on-surface group-hover:text-primary transition-colors flex items-center gap-1.5 truncate cursor-pointer"
                                  >
                                    {item.title}
                                    <Icon
                                      name="open_in_new"
                                      size={14}
                                      className="opacity-0 group-hover:opacity-100 transition-opacity text-primary flex-shrink-0"
                                    />
                                  </h4>
                                </div>
                                <p className="text-xs text-on-surface-variant mt-1 truncate">
                                  {item.subtitle}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                    item.status === "In Progress"
                                      ? "bg-blue-50 text-blue-700 border border-blue-200"
                                      : item.status === "On Hold"
                                        ? "bg-orange-50 text-orange-700 border border-orange-200"
                                        : item.status === "Completed"
                                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                          : item.status === "Pending"
                                            ? "bg-orange-50 text-orange-700 border border-orange-200"
                                            : "bg-amber-50 text-amber-700 border border-amber-200"
                                  }`}
                                >
                                  {item.status || "Not Started"}
                                </span>
                              </div>
                            </div>

                            {/* Dates & Quick Stats */}
                            <div className="mt-3 pt-3 border-t border-outline-variant/20 flex flex-wrap items-center justify-between text-xs text-on-surface-variant gap-2">
                              {isTask ? (
                                <div className="flex items-center gap-3 font-medium flex-wrap">
                                  <span className="flex items-center gap-1">
                                    <Icon name="timer" size={14} className="text-on-surface-variant/70" />
                                    <span>Est: <strong className="text-on-surface">{estDisplay}</strong></span>
                                  </span>
                                  {actDisplay !== "—" && (
                                    <span className="flex items-center gap-1">
                                      <Icon name="schedule" size={14} className="text-purple-600" />
                                      <span>Act: <strong className="text-purple-700">{actDisplay}</strong></span>
                                    </span>
                                  )}
                                  {item.createdAt && (
                                    <span className="flex items-center gap-1 text-[11px] text-on-surface-variant/70">
                                      <Icon name="calendar_today" size={13} />
                                      {formatDisplayDate(item.createdAt)}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 font-medium">
                                  <Icon name="calendar_today" size={14} className="text-on-surface-variant/70" />
                                  <span>
                                    {item.startDate ? formatDisplayDate(item.startDate) : "No start date"} →{" "}
                                    {item.endDate ? formatDisplayDate(item.endDate) : "No deadline"}
                                  </span>
                                </div>
                              )}

                              <span
                                onClick={() => {
                                  setIsProjectsModalOpen(false);
                                  const empName = projectEmployee?.name || "";
                                  setProjectEmployee(null);
                                  if (isTask) {
                                    navigate(`/admin/other-tasks`);
                                  } else {
                                    navigate(`/admin/projects/${item.id || item._id}?tab=submodules${empName ? `&employee=${encodeURIComponent(empName)}` : ""}`, {
                                      state: { tab: "submodules", employee: empName },
                                    });
                                  }
                                }}
                                className="text-primary font-bold flex items-center gap-1 group-hover:underline cursor-pointer"
                              >
                                {isTask ? "View in Other Tasks" : "View Project Details"}
                                <Icon name="arrow_forward" size={14} />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-outline-variant/20 bg-surface-container-low flex justify-end">
              <button
                onClick={() => {
                  setIsProjectsModalOpen(false);
                  setProjectEmployee(null);
                }}
                className="px-5 py-2 bg-surface-container text-on-surface hover:bg-surface-container-high rounded-lg text-sm font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Admin Notice Review Modal (Just Accept / Reject) ── */}
      <AdminNoticeReviewModal
        isOpen={isNoticeReviewModalOpen}
        onClose={() => {
          setIsNoticeReviewModalOpen(false);
          setSelectedNoticeReq(null);
        }}
        request={selectedNoticeReq}
        onSuccess={() => {
          fetchEmployees();
        }}
      />
    </div>
  );
}

export default Employees;