import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import Icon from "./Icon";
import { useToast } from "../context/ToastContext";
import { updateProjectLiveChecklist, startLiveLaunchWork, stopLiveLaunchWork, getProjectById, mapProjectToFrontend } from "../api/projectService";
import { getProjectTypes } from "../api/projectTypeService";
import { getEmployees } from "../api/employeeService";



const ProjectLiveChecklistModal = ({ projectObj, onClose, onUpdated }) => {
  const toast = useToast();
  const user = useSelector((state) => state.auth.user);

  const [currentProject, setCurrentProject] = useState(projectObj);
  const [liveLaunchLogs, setLiveLaunchLogs] = useState(projectObj?.liveLaunchLogs || []);
  const [liveLaunchStatus, setLiveLaunchStatus] = useState(projectObj?.liveLaunchStatus || "Not Started");
  const [isTimeActionLoading, setIsTimeActionLoading] = useState(false);

  // Stop Session Dialog State
  const [showStopModal, setShowStopModal] = useState(false);
  const [stopStatus, setStopStatus] = useState("Pending");
  const [stopNotes, setStopNotes] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showHistory, setShowHistory] = useState(false);

  // Employee Assignment State
  const [assignedEmpId, setAssignedEmpId] = useState(projectObj?.assignedLiveEmployeeId || "");
  const [assignedEmpName, setAssignedEmpName] = useState(projectObj?.assignedLiveEmployeeName || "");
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [isLiveLaunched, setIsLiveLaunched] = useState(Boolean(projectObj?.isLiveLaunched));

  // Management Check: Admin or Subadmin with project permissions can assign employees and manage checklist points
  const canManageLiveAssignment = React.useMemo(() => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (user.role === 'subadmin') {
      const perms = user.permissions?.projects;
      return Boolean(perms?.view || perms?.edit || !user.permissions);
    }
    return false;
  }, [user]);

  // Fetch project-assigned employees for Admin assignment dropdown
  useEffect(() => {
    const loadProjectEmployees = async () => {
      const empMap = new Map();

      const addEmp = (id, name, desig) => {
        const key = String(id || name).trim();
        if (!key) return;
        const lowerKey = key.toLowerCase();
        if (!empMap.has(lowerKey)) {
          empMap.set(lowerKey, { id: id || key, name: name || id, designation: desig || "" });
        }
      };

      // Helper to process name or comma-separated names
      const processNameStr = (str, defaultId = "", defaultDesig = "") => {
        if (!str || typeof str !== "string") return;
        const parts = str.split(",").map((s) => s.trim()).filter(Boolean);
        parts.forEach((p) => {
          addEmp(parts.length === 1 ? defaultId || p : p, p, defaultDesig);
        });
      };

      // 1. Extract from project.employees / project.assignEmployee
      const pEmps = Array.isArray(projectObj?.employees)
        ? projectObj.employees
        : (Array.isArray(projectObj?.assignEmployee)
            ? projectObj.assignEmployee
            : (typeof projectObj?.assignEmployee === "string" ? [projectObj.assignEmployee] : []));

      pEmps.forEach((emp) => {
        if (typeof emp === 'object' && emp !== null) {
          const eId = emp._id || emp.id || emp.employeeId || "";
          const eName = emp.fullName || emp.name || emp.employeeName || "";
          const eDesig = emp.designation || "";
          if (eName) {
            processNameStr(eName, eId, eDesig);
          } else if (eId) {
            addEmp(eId, eId, eDesig);
          }
        } else if (typeof emp === 'string') {
          processNameStr(emp);
        }
      });

      // 2. Extract from modules and submodules
      (projectObj?.modules || []).forEach((m) => {
        const empStr = m.assignedEmployee || m.developer;
        if (empStr) {
          processNameStr(empStr, m.employeeId || m.developerId || "");
        }
        (m.submodules || m.subModules || []).forEach((sm) => {
          const smEmpStr = sm.assignedEmployee || sm.developer;
          if (smEmpStr) {
            processNameStr(smEmpStr, sm.employeeId || sm.developerId || "");
          }
        });
      });

      // 3. Fetch system employees list to enrich names/IDs or provide fallback
      try {
        const res = await getEmployees();
        const allEmps = (res && res.success && Array.isArray(res.data)) ? res.data : (Array.isArray(res) ? res : []);
        
        // Build map of system employees by lowercase full name
        const sysEmpByName = new Map();
        const sysEmpById = new Map();
        allEmps.forEach((sysEmp) => {
          const sysId = String(sysEmp._id || sysEmp.id || sysEmp.employeeId || "").trim();
          const sysName = (sysEmp.fullName || sysEmp.name || sysEmp.employeeName || "").trim();
          if (sysId) sysEmpById.set(sysId, sysEmp);
          if (sysName) sysEmpByName.set(sysName.toLowerCase(), sysEmp);
        });

        // Refine empMap: replace temp/string keys with actual system employee objects where matching
        const refinedMap = new Map();

        empMap.forEach((pEmp) => {
          const pNameLower = String(pEmp.name).trim().toLowerCase();
          const pId = String(pEmp.id).trim();

          const matchedSysEmp = sysEmpById.get(pId) || sysEmpByName.get(pNameLower);
          if (matchedSysEmp) {
            const sysId = matchedSysEmp._id || matchedSysEmp.id || matchedSysEmp.employeeId || pEmp.id;
            const sysName = matchedSysEmp.fullName || matchedSysEmp.name || matchedSysEmp.employeeName || pEmp.name;
            const sysDesig = matchedSysEmp.designation || pEmp.designation || "";
            const key = sysName.trim().toLowerCase();
            if (!refinedMap.has(key)) {
              refinedMap.set(key, { id: sysId, name: sysName, designation: sysDesig });
            }
          } else {
            // Keep if valid single person name/id (not comma separated)
            if (!pEmp.name.includes(",")) {
              const key = pEmp.name.trim().toLowerCase();
              if (!refinedMap.has(key)) {
                refinedMap.set(key, pEmp);
              }
            }
          }
        });

        // Fallback: If no assigned employees exist on this project yet, show all system employees
        if (refinedMap.size === 0 && allEmps.length > 0) {
          allEmps.forEach((sysEmp) => {
            const sysId = sysEmp._id || sysEmp.id || "";
            const sysName = sysEmp.fullName || sysEmp.name || sysEmp.employeeName || "";
            const sysDesig = sysEmp.designation || "";
            if (sysName) {
              const key = sysName.trim().toLowerCase();
              if (!refinedMap.has(key)) {
                refinedMap.set(key, { id: sysId || sysName, name: sysName, designation: sysDesig });
              }
            }
          });
        }

        setEmployeeOptions(Array.from(refinedMap.values()));
        return;
      } catch (err) {
        console.error("Failed to load employees for assignment:", err);
      }

      setEmployeeOptions(Array.from(empMap.values()));
    };

    if (canManageLiveAssignment) {
      loadProjectEmployees();
    }
  }, [canManageLiveAssignment, projectObj]);

  // Permission Check: Strictly restrict launch & verification rights:
  // 1. Admin/Subadmin CANNOT launch (View-only for management)
  // 2. Once launched, locked
  // 3. ONLY the employee explicitly assigned for Live Launch by Admin/Subadmin can launch & edit checklist!
  // 4. If NO employee has been assigned for Live Launch yet, NO employee can launch or edit checklist!
  const canLaunchAndEdit = React.useMemo(() => {
    if (isLiveLaunched) return false;
    if (!user) return false;
    if (user.role === 'admin' || user.role === 'subadmin') return false;

    const uName = (user.name || user.fullName || user.employeeName || "").trim().toLowerCase();
    const uId = String(user.id || user._id || user.employeeId || "").trim();

    const liveEmpId = String(assignedEmpId || projectObj?.assignedLiveEmployeeId || "").trim();
    const liveEmpName = (assignedEmpName || projectObj?.assignedLiveEmployeeName || "").trim().toLowerCase();

    // If NO employee is assigned by Admin yet, NO employee has permission!
    if (!liveEmpId && !liveEmpName) {
      return false;
    }

    // ONLY the assigned Live employee has permission!
    if (liveEmpId && uId && liveEmpId === uId) return true;
    if (liveEmpName && uName && (liveEmpName === uName || liveEmpName.includes(uName) || uName.includes(liveEmpName))) return true;

    return false;
  }, [user, projectObj, assignedEmpId, assignedEmpName, isLiveLaunched]);

  const [checklist, setChecklist] = useState(() => {
    if (projectObj?.liveChecklist && projectObj.liveChecklist.length > 0) {
      return projectObj.liveChecklist.map((item, idx) => ({
        id: item.id || item._id || `item_${idx}`,
        title: item.title || "",
        type: item.type || (item.title?.toLowerCase().includes("link") ? "url" : "yes_no"),
        value: item.value || (item.type === "yes_no" ? "No" : ""),
        isVerified: Boolean(item.isVerified),
        isCustom: Boolean(item.isCustom)
      }));
    }
    return [];
  });

  useEffect(() => {
    // If project checklist is empty, try loading default points for this project type
    if (!projectObj?.liveChecklist || projectObj.liveChecklist.length === 0) {
      const loadTypeDefaults = async () => {
        try {
          const res = await getProjectTypes();
          if (res.success && res.data) {
            const pTypeName = (projectObj?.type || projectObj?.projectType || "").trim().toLowerCase();
            const matchedType = res.data.find(
              (pt) => pt.name && pt.name.trim().toLowerCase() === pTypeName
            );

            if (matchedType && matchedType.defaultChecklist && matchedType.defaultChecklist.length > 0) {
              const loadedPoints = matchedType.defaultChecklist.map((item, idx) => ({
                id: item.id || item._id || `pt_${idx}`,
                title: item.title || "",
                type: item.type || "yes_no",
                value: item.type === "yes_no" ? "No" : "",
                isVerified: false,
                isCustom: false
              }));
              setChecklist(loadedPoints);
            }
          }
        } catch (e) {
          console.error("Failed to load project type default checklist:", e);
        }
      };
      loadTypeDefaults();
    }
  }, [projectObj]);

  // Sync state when projectObj prop changes
  useEffect(() => {
    if (!projectObj) return;
    setCurrentProject(projectObj);
    if (projectObj.liveLaunchLogs) setLiveLaunchLogs(projectObj.liveLaunchLogs);
    if (projectObj.liveLaunchStatus) setLiveLaunchStatus(projectObj.liveLaunchStatus);
    if (projectObj.assignedLiveEmployeeId !== undefined) setAssignedEmpId(projectObj.assignedLiveEmployeeId || "");
    if (projectObj.assignedLiveEmployeeName !== undefined) setAssignedEmpName(projectObj.assignedLiveEmployeeName || "");
    if (projectObj.isLiveLaunched !== undefined) setIsLiveLaunched(Boolean(projectObj.isLiveLaunched));
    if (projectObj.liveChecklist && projectObj.liveChecklist.length > 0) {
      setChecklist(projectObj.liveChecklist.map((item, idx) => ({
        id: item.id || item._id || `item_${idx}`,
        title: item.title || "",
        type: item.type || (item.title?.toLowerCase().includes("link") ? "url" : "yes_no"),
        value: item.value || (item.type === "yes_no" ? "No" : ""),
        isVerified: Boolean(item.isVerified),
        isCustom: Boolean(item.isCustom)
      })));
    }
  }, [projectObj]);

  // Fetch fresh project details from backend on modal mount to get current running status / logs
  useEffect(() => {
    const pId = projectObj?.id || projectObj?._id;
    if (!pId) return;

    let isMounted = true;
    const fetchFreshProjectDetails = async () => {
      try {
        const res = await getProjectById(pId);
        if (isMounted && res && res.success && res.project) {
          const freshProj = res.project.id ? res.project : mapProjectToFrontend(res.project);
          setCurrentProject(freshProj);
          if (freshProj.liveLaunchLogs) setLiveLaunchLogs(freshProj.liveLaunchLogs);
          if (freshProj.liveLaunchStatus) setLiveLaunchStatus(freshProj.liveLaunchStatus);
          if (freshProj.assignedLiveEmployeeId) setAssignedEmpId(freshProj.assignedLiveEmployeeId);
          if (freshProj.assignedLiveEmployeeName) setAssignedEmpName(freshProj.assignedLiveEmployeeName);
          if (freshProj.isLiveLaunched !== undefined) setIsLiveLaunched(Boolean(freshProj.isLiveLaunched));
          if (freshProj.liveChecklist && freshProj.liveChecklist.length > 0) {
            setChecklist(freshProj.liveChecklist.map((item, idx) => ({
              id: item.id || item._id || `item_${idx}`,
              title: item.title || "",
              type: item.type || (item.title?.toLowerCase().includes("link") ? "url" : "yes_no"),
              value: item.value || (item.type === "yes_no" ? "No" : ""),
              isVerified: Boolean(item.isVerified),
              isCustom: Boolean(item.isCustom)
            })));
          }
          if (onUpdated) onUpdated(freshProj);
        }
      } catch (err) {
        console.error("Error fetching fresh live launch project details:", err);
      }
    };

    fetchFreshProjectDetails();
    return () => {
      isMounted = false;
    };
  }, [projectObj?.id, projectObj?._id]);

  const [isSaving, setIsSaving] = useState(false);

  // New Custom Point Form
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState("yes_no");
  const [isAddingPoint, setIsAddingPoint] = useState(false);

  const handleItemValueChange = (id, newValue) => {
    if (!canLaunchAndEdit) return;
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const isVerified = item.type === "yes_no" ? newValue === "Yes" : Boolean(newValue && newValue.trim().length > 0);
          return { ...item, value: newValue, isVerified };
        }
        return item;
      })
    );
  };

  const handleAddCustomPoint = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.error("Please enter a point title");
      return;
    }
    const newItem = {
      id: `custom_${Date.now()}`,
      title: newTitle.trim(),
      type: newType,
      value: newType === "yes_no" ? "No" : "",
      isVerified: false,
      isCustom: true
    };
    setChecklist((prev) => [...prev, newItem]);
    setNewTitle("");
    setNewType("yes_no");
    setIsAddingPoint(false);
    toast.success("Custom checklist point added");
  };

  const handleDeletePoint = (id) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
    toast.success("Checklist point removed");
  };

  const handleSaveProgress = async (isAssignmentSave = false) => {
    if (!canManageLiveAssignment && !canLaunchAndEdit) {
      toast.error("You are not authorized to update this checklist");
      return;
    }
    setIsSaving(true);
    try {
      const res = await updateProjectLiveChecklist(projectObj.id || projectObj._id, {
        liveChecklist: checklist,
        isLiveLaunched,
        assignedLiveEmployeeId: assignedEmpId,
        assignedLiveEmployeeName: assignedEmpName,
        isAssignmentSave: Boolean(isAssignmentSave)
      });
      if (res && res.success) {
        if (isAssignmentSave && assignedEmpName) {
          toast.success(`Assigned ${assignedEmpName} for Live Launch. Push notification sent!`);
        } else {
          toast.success("Checklist assignment & progress saved successfully");
        }
        if (onUpdated) {
          onUpdated(
            res.project || {
              ...projectObj,
              liveChecklist: checklist,
              isLiveLaunched,
              assignedLiveEmployeeId: assignedEmpId,
              assignedLiveEmployeeName: assignedEmpName
            }
          );
        }
        onClose();
      } else {
        toast.error(res?.message || "Failed to save checklist");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to save checklist");
    } finally {
      setIsSaving(false);
    }
  };

  // Active session detection
  const activeLog = React.useMemo(() => {
    const uId = String(user?.id || user?._id || user?.employeeId || "").trim().toLowerCase();
    const uName = String(user?.name || user?.fullName || user?.employeeName || "").trim().toLowerCase();

    return (liveLaunchLogs || []).find((l) => {
      if (l.endTime) return false;
      const logEmpId = String(l.employeeId?._id || l.employeeId?.id || l.employeeId || "").trim().toLowerCase();
      const logEmpName = String(l.employeeName || "").trim().toLowerCase();

      if (uId && logEmpId && logEmpId === uId) return true;
      if (uName && logEmpName && (logEmpName === uName || logEmpName.includes(uName) || uName.includes(logEmpName))) return true;
      return !l.endTime;
    });
  }, [liveLaunchLogs, user]);

  // Real-time ticker
  useEffect(() => {
    if (!activeLog || !activeLog.startTime) {
      setElapsedSeconds(0);
      return;
    }
    const startMs = new Date(activeLog.startTime).getTime();
    const updateElapsed = () => {
      const nowMs = Date.now();
      const diffSecs = Math.max(0, Math.floor((nowMs - startMs) / 1000));
      setElapsedSeconds(diffSecs);
    };
    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [activeLog]);

  const formatTimer = (totalSecs) => {
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const formatLogDateTime = (isoDate) => {
    if (!isoDate) return "";
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });
  };

  const handleStartWork = async () => {
    if (!canLaunchAndEdit) {
      toast.error("Only the assigned employee can start live launch work.");
      return;
    }
    setIsTimeActionLoading(true);
    try {
      const pId = currentProject?.id || currentProject?._id || projectObj?.id || projectObj?._id;
      const res = await startLiveLaunchWork(pId);
      if (res && res.success) {
        toast.success("▶ Live launch work session started!");
        if (res.project) {
          const mapped = res.project.id ? res.project : mapProjectToFrontend(res.project);
          setCurrentProject(mapped);
          setLiveLaunchLogs(mapped.liveLaunchLogs || []);
          setLiveLaunchStatus(mapped.liveLaunchStatus || "In Progress");
          if (onUpdated) onUpdated(mapped);
        } else if (res.activeLog) {
          setLiveLaunchLogs((prev) => [...prev, res.activeLog]);
          setLiveLaunchStatus("In Progress");
        }
      } else {
        if (res.alreadyRunning) {
          toast.error(res.message || "Another task is already in progress. Please stop it first.");
        } else {
          toast.error(res?.message || "Failed to start live launch work.");
        }
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to start live launch work");
    } finally {
      setIsTimeActionLoading(false);
    }
  };

  const handleOpenStopModal = () => {
    setStopStatus("Pending");
    setStopNotes("");
    setShowStopModal(true);
  };

  const handleConfirmStopWork = async () => {
    setIsTimeActionLoading(true);
    try {
      const pId = currentProject?.id || currentProject?._id || projectObj?.id || projectObj?._id;
      const res = await stopLiveLaunchWork(pId, {
        status: stopStatus,
        notes: stopNotes
      });
      if (res && res.success) {
        toast.success(`⏹ Work session recorded as ${stopStatus} in TimeSheet!`);
        setShowStopModal(false);
        if (res.project) {
          const mapped = res.project.id ? res.project : mapProjectToFrontend(res.project);
          setCurrentProject(mapped);
          setLiveLaunchLogs(mapped.liveLaunchLogs || []);
          setLiveLaunchStatus(mapped.liveLaunchStatus || stopStatus);
          if (onUpdated) onUpdated(mapped);
        }
      } else {
        toast.error(res?.message || "Failed to stop live launch work");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to stop live launch work");
    } finally {
      setIsTimeActionLoading(false);
    }
  };

  const handleToggleLaunchLive = async () => {
    if (!canLaunchAndEdit) {
      toast.error("You are not authorized to launch this project live");
      return;
    }

    // One-way rule: Once launched, cannot revert back to Not Live
    if (isLiveLaunched) {
      toast.info("This project is already LAUNCHED LIVE and cannot be un-launched.");
      return;
    }

    // Validate if any mandatory item is missing
    const unverifiedItems = checklist.filter((item) => {
      if (item.type === "yes_no") {
        return item.value !== "Yes";
      }
      return !item.value || !item.value.trim();
    });

    if (unverifiedItems.length > 0) {
      const titles = unverifiedItems.map((i) => `• ${i.title}`).join("\n");
      toast.error(`Please complete/verify all checklist items before launching live:\n${titles}`);
      return;
    }

    setIsSaving(true);

    try {
      const res = await updateProjectLiveChecklist(projectObj.id || projectObj._id, {
        liveChecklist: checklist,
        isLiveLaunched: true,
        assignedLiveEmployeeId: assignedEmpId,
        assignedLiveEmployeeName: assignedEmpName
      });
      if (res && res.success) {
        setIsLiveLaunched(true);
        setLiveLaunchStatus("Completed");
        const mapped = res.project ? (res.project.id ? res.project : mapProjectToFrontend(res.project)) : null;
        if (mapped) {
          setCurrentProject(mapped);
          setLiveLaunchLogs(mapped.liveLaunchLogs || []);
        }
        toast.success("🎉 Project Launched LIVE Successfully & Completed in TimeSheet!");
        if (onUpdated) {
          const updatedProjData = mapped || {
            ...projectObj,
            isLiveLaunched: true,
            liveLaunchStatus: "Completed",
            liveChecklist: checklist,
            assignedLiveEmployeeId: assignedEmpId,
            assignedLiveEmployeeName: assignedEmpName
          };
          onUpdated(updatedProjData);
        }
        onClose();
      } else {
        toast.error(res?.message || "Failed to update live launch status");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update live launch status");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal Container */}
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-[650px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
        
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-primary flex items-center justify-center flex-shrink-0">
              <Icon name={isLiveLaunched ? "check_circle" : "task_alt"} size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-on-surface tracking-tight">
                  Live Launch Checklist
                </h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                  isLiveLaunched ? "bg-emerald-100 text-emerald-800 border border-emerald-300" : "bg-rose-100 text-rose-800 border border-rose-300"
                }`}>
                  {isLiveLaunched ? "LIVE" : "NOT LIVE"}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant font-medium mt-0.5 flex items-center flex-wrap gap-1.5">
                <span>Project: <strong className="text-on-surface">{projectObj?.name || projectObj?.projectName}</strong></span>
                {(assignedEmpName || projectObj?.assignedLiveEmployeeName) && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                    Assigned: {assignedEmpName || projectObj?.assignedLiveEmployeeName}
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
          
          {/* Admin / Subadmin Employee Assignment Section */}
          {canManageLiveAssignment && (
            <div className="p-4 bg-gradient-to-r from-primary/5 to-primary/10 border border-primary/20 rounded-xl space-y-2.5">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-on-surface flex items-center gap-1.5 uppercase tracking-wider">
                  <Icon name="person_add" size={16} className="text-primary" />
                  Assign Employee for Live Launch
                </label>
                {assignedEmpName && (
                  <span className="text-[11px] font-extrabold text-primary bg-white border border-primary/30 px-2.5 py-0.5 rounded-full shadow-sm">
                    Assigned: {assignedEmpName}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  disabled={isLiveLaunched}
                  value={assignedEmpId}
                  onChange={(e) => {
                    if (isLiveLaunched) return;
                    const selectedId = e.target.value;
                    setAssignedEmpId(selectedId);
                    const empObj = employeeOptions.find(
                      (emp) => String(emp.id || emp._id) === String(selectedId)
                    );
                    const selectedName = empObj ? (empObj.name || empObj.fullName || empObj.employeeName || "") : "";
                    setAssignedEmpName(selectedName);
                  }}
                  className="flex-1 px-3 py-2 bg-white border border-outline-variant/30 rounded-lg text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary shadow-sm disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                >
                  <option value="">-- Select Employee Responsible for Live Launch --</option>
                  {employeeOptions.map((emp, idx) => {
                    const empId = emp.id || emp._id || `emp_${idx}`;
                    const empName = emp.name || emp.fullName || emp.employeeName || "Employee";
                    return (
                      <option key={empId} value={empId}>
                        {empName} {emp.designation ? `(${emp.designation})` : ""}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={() => handleSaveProgress(true)}
                  disabled={isSaving || isLiveLaunched}
                  className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 shadow-sm flex items-center gap-1 flex-shrink-0 active:scale-95 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Icon name="save" size={15} />
                  Save Assignment
                </button>
              </div>
              <p className="text-[11px] text-on-surface-variant font-medium">
                {isLiveLaunched
                  ? "Project is already Launched LIVE. Employee assignment is locked."
                  : "Assign an employee who will be responsible for completing all checklist verification points and executing the Live Launch."}
              </p>
            </div>
          )}

          {/* Employee Status Banner */}
          {user?.role !== 'admin' && (
            <div>
              {isLiveLaunched ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800 font-semibold">
                  <Icon name="verified" size={18} className="text-emerald-600 flex-shrink-0" />
                  <span>This project has been launched LIVE. Checklist is locked.</span>
                </div>
              ) : canLaunchAndEdit ? (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800 font-semibold shadow-sm">
                  <Icon name="check_circle" size={18} className="text-emerald-600 flex-shrink-0" />
                  <span>
                    You are assigned as the responsible employee for this Live Launch. Please verify all points below and click <strong>LAUNCH LIVE</strong>.
                  </span>
                </div>
              ) : !assignedEmpId && !assignedEmpName && !projectObj?.assignedLiveEmployeeId && !projectObj?.assignedLiveEmployeeName ? (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5 text-xs text-amber-800 font-semibold">
                  <Icon name="warning" size={18} className="text-amber-600 flex-shrink-0" />
                  <span>
                    No employee has been assigned for Live Launch on this project yet. Please contact Admin to assign an employee.
                  </span>
                </div>
              ) : (
                <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl flex items-center gap-2.5 text-xs text-slate-700 font-semibold">
                  <Icon name="lock" size={18} className="text-slate-500 flex-shrink-0" />
                  <span>
                    Assigned to <strong>{assignedEmpName || projectObj?.assignedLiveEmployeeName || "another employee"}</strong>. Only the assigned employee can complete the checklist and launch live.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Live Launch Time Tracking & Timesheet Integration Section */}
          <div className="rounded-xl border border-outline-variant/30 overflow-hidden bg-white shadow-sm">
            {/* Header / Current Session Bar */}
            <div className={`p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
              activeLog
                ? "bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent border-l-4 border-l-emerald-500"
                : liveLaunchStatus === "Pending"
                ? "bg-amber-500/5 border-l-4 border-l-amber-500"
                : isLiveLaunched
                ? "bg-emerald-50/50 border-l-4 border-l-emerald-600"
                : "bg-surface-container-low/60 border-l-4 border-l-slate-400"
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  activeLog
                    ? "bg-emerald-100 text-emerald-700 animate-pulse"
                    : liveLaunchStatus === "Pending"
                    ? "bg-amber-100 text-amber-700"
                    : isLiveLaunched
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}>
                  <Icon name={activeLog ? "timer" : liveLaunchStatus === "Pending" ? "pause_circle" : isLiveLaunched ? "check_circle" : "schedule"} size={22} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-on-surface uppercase tracking-wider">
                      Live Launch Work Time
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                      activeLog
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300 animate-pulse"
                        : liveLaunchStatus === "Pending"
                        ? "bg-amber-100 text-amber-800 border-amber-300"
                        : isLiveLaunched
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : "bg-slate-100 text-slate-700 border-slate-300"
                    }`}>
                      {activeLog ? "In Progress" : liveLaunchStatus}
                    </span>
                    <span className="px-1.5 py-0.5 bg-primary/10 text-primary text-[10px] font-bold rounded flex items-center gap-1">
                      <Icon name="event_note" size={12} />
                      TimeSheet Synced
                    </span>
                  </div>

                  {activeLog ? (
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-mono text-lg font-black text-emerald-700 tracking-wider">
                        {formatTimer(elapsedSeconds)}
                      </span>
                      <span className="text-[11px] text-on-surface-variant font-medium">
                        (Started today at {new Date(activeLog.startTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })})
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-on-surface-variant font-medium mt-0.5">
                      {isLiveLaunched
                        ? "All live launch time logs recorded and finalized."
                        : liveLaunchStatus === "Pending"
                        ? "Previous session ended as Pending. Click Resume Work to start today's session."
                        : "Track time spent verifying checklist and launching project. Automatically adds to your Daily TimeSheet."}
                    </p>
                  )}
                </div>
              </div>

              {/* Action Buttons for Assigned Employee */}
              {canLaunchAndEdit && !isLiveLaunched && (
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-shrink-0">
                  {activeLog ? (
                    <button
                      type="button"
                      onClick={handleOpenStopModal}
                      disabled={isTimeActionLoading}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white text-xs font-extrabold rounded-lg shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                      title="Stop session and set status (e.g. Pending or Completed)"
                    >
                      <Icon name="stop_circle" size={16} />
                      <span>Stop / Set Pending</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartWork}
                      disabled={isTimeActionLoading}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-extrabold rounded-lg shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                      title="Start tracking time on Live Launch"
                    >
                      <Icon name="play_arrow" size={16} />
                      <span>{liveLaunchStatus === "Pending" ? "Resume Work" : "Start Work"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Sessions History Accordion / Toggle */}
            {liveLaunchLogs && liveLaunchLogs.length > 0 && (
              <div className="border-t border-outline-variant/20 px-4 py-2.5 bg-surface-container-low/30">
                <div className="flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => setShowHistory(!showHistory)}
                    className="text-[11px] font-bold text-on-surface flex items-center gap-1.5 hover:text-primary transition-colors cursor-pointer"
                  >
                    <Icon name={showHistory ? "expand_less" : "expand_more"} size={16} />
                    <span>Time Logged History ({liveLaunchLogs.length} session{liveLaunchLogs.length > 1 ? "s" : ""})</span>
                  </button>
                  <span className="text-[10px] font-bold text-on-surface-variant">
                    Total: {liveLaunchLogs.reduce((sum, l) => sum + (Number(l.totalMinutes) || 0), 0)} mins logged
                  </span>
                </div>

                {showHistory && (
                  <div className="mt-2.5 space-y-1.5 max-h-[160px] overflow-y-auto pr-1 custom-scrollbar">
                    {liveLaunchLogs.map((logItem, lIdx) => {
                      const isLogActive = !logItem.endTime;
                      return (
                        <div
                          key={logItem._id || lIdx}
                          className="p-2 bg-white rounded-lg border border-outline-variant/20 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${isLogActive ? "bg-emerald-500 animate-ping" : "bg-slate-400"}`} />
                            <div className="truncate">
                              <span className="font-bold text-on-surface">
                                {formatLogDateTime(logItem.startTime)}
                              </span>
                              {logItem.endTime && (
                                <span className="text-on-surface-variant ml-1 font-medium">
                                  → {new Date(logItem.endTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}
                                </span>
                              )}
                              {logItem.notes && (
                                <p className="text-[10px] text-on-surface-variant italic truncate mt-0.5">
                                  "{logItem.notes}"
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isLogActive
                                ? "bg-emerald-100 text-emerald-800"
                                : logItem.status === "Completed"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}>
                              {isLogActive ? "Running" : logItem.status || "Pending"}
                            </span>
                            <span className="font-extrabold text-on-surface text-[11px]">
                              {isLogActive ? `${formatTimer(elapsedSeconds)}` : `${logItem.totalMinutes || 0}m`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Checklist Items List */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <h4 className="font-extrabold text-sm text-on-surface uppercase tracking-wider flex items-center gap-1.5">
                <Icon name="checklist" size={18} className="text-primary" />
                Checklist Verification Points ({checklist.length})
              </h4>
              {(!isLiveLaunched && (canManageLiveAssignment || canLaunchAndEdit)) && (
                <button
                  type="button"
                  onClick={() => setIsAddingPoint(!isAddingPoint)}
                  className="px-3 py-1 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Icon name={isAddingPoint ? "close" : "add"} size={16} />
                  {isAddingPoint ? "Cancel" : "Add Extra Point"}
                </button>
              )}
            </div>

            {/* Inline Add Custom Point Form */}
            {(!isLiveLaunched && (canManageLiveAssignment || canLaunchAndEdit)) && isAddingPoint && (
              <form onSubmit={handleAddCustomPoint} className="p-3 bg-surface-container-low border border-primary/30 rounded-xl space-y-3 animate-fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Point Title</label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g. SSL Certificate Enabled"
                      className="w-full px-3 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Point Type</label>
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                    >
                      <option value="yes_no">Yes / No Select</option>
                      <option value="url">URL Link Input</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 cursor-pointer shadow-sm"
                  >
                    Add Point
                  </button>
                </div>
              </form>
            )}

            {/* Checklist Items Table / List */}
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
              {checklist.map((item, idx) => {
                const isOk = item.type === "yes_no" ? item.value === "Yes" : Boolean(item.value && item.value.trim());

                return (
                  <div
                    key={item.id || idx}
                    className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                      isOk ? "bg-emerald-50/40 border-emerald-200" : "bg-surface-container-low border-outline-variant/20"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold flex-shrink-0 ${
                        isOk ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-600"
                      }`}>
                        {isOk ? <Icon name="check" size={14} /> : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-on-surface block truncate" title={item.title}>
                          {item.title}
                        </span>
                        <span className="text-[10px] text-on-surface-variant/70 font-semibold block">
                          Type: {item.type === "url" ? "URL Link Input" : "Yes / No Selection"}
                          {item.isCustom && <span className="ml-1 text-primary font-bold">(Custom)</span>}
                        </span>
                      </div>
                    </div>

                    {/* Action Input / Controls */}
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-shrink-0">
                      {item.type === "yes_no" ? (
                        <div className="flex items-center bg-white border border-outline-variant/30 rounded-lg p-0.5 shadow-sm">
                          <button
                            type="button"
                            disabled={!canLaunchAndEdit}
                            onClick={() => canLaunchAndEdit && handleItemValueChange(item.id, "Yes")}
                            className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${
                              item.value === "Yes"
                                ? "bg-emerald-600 text-white shadow-sm"
                                : "text-slate-500 hover:bg-slate-100"
                            } ${!canLaunchAndEdit ? "cursor-not-allowed opacity-80" : "cursor-pointer"}`}
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            disabled={!canLaunchAndEdit}
                            onClick={() => canLaunchAndEdit && handleItemValueChange(item.id, "No")}
                            className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${
                              item.value === "No" || !item.value
                                ? (canLaunchAndEdit ? "bg-red-600 text-white shadow-sm" : "bg-slate-200 text-slate-700 shadow-sm")
                                : "text-slate-500 hover:bg-slate-100"
                            } ${!canLaunchAndEdit ? "cursor-not-allowed opacity-80" : "cursor-pointer"}`}
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <div className="relative w-full sm:w-[220px]">
                          <input
                            type="text"
                            disabled={!canLaunchAndEdit}
                            readOnly={!canLaunchAndEdit}
                            value={item.value || ""}
                            onChange={(e) => canLaunchAndEdit && handleItemValueChange(item.id, e.target.value)}
                            placeholder={canLaunchAndEdit ? "Enter URL link..." : "No link entered"}
                            className="w-full px-2.5 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary pr-7 disabled:bg-slate-50 disabled:text-slate-800 disabled:cursor-not-allowed"
                          />
                          {item.value && (
                            <a
                              href={item.value.startsWith("http") ? item.value : `https://${item.value}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-primary hover:text-primary-dark"
                              title="Open link"
                            >
                              <Icon name="open_in_new" size={14} />
                            </a>
                          )}
                        </div>
                      )}

                      {/* Delete Point — Admin / Subadmin with projects access can delete points */}
                      {!isLiveLaunched && canManageLiveAssignment && (
                        <button
                          type="button"
                          onClick={() => handleDeletePoint(item.id)}
                          className="p-1.5 text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer"
                          title="Remove point from this project"
                        >
                          <Icon name="delete" size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-outline-variant/20 flex flex-col sm:flex-row justify-between items-center gap-3 bg-surface-container-low/40 rounded-b-xl flex-shrink-0">
          <div>
            {!isLiveLaunched && (canManageLiveAssignment || canLaunchAndEdit) ? (
              <button
                type="button"
                onClick={() => handleSaveProgress(false)}
                disabled={isSaving}
                className="px-4 py-2 border border-outline-variant/30 rounded-lg font-bold text-xs hover:bg-surface-container transition-colors cursor-pointer text-on-surface w-full sm:w-auto"
              >
                Save Progress
              </button>
            ) : (
              <span className="text-xs text-on-surface-variant/80 font-bold italic">
                {isLiveLaunched
                  ? "🔒 Project Launched LIVE"
                  : canManageLiveAssignment
                  ? "🔒 Management View Only (Only assigned employee can launch)"
                  : !assignedEmpId && !assignedEmpName && !projectObj?.assignedLiveEmployeeId && !projectObj?.assignedLiveEmployeeName
                  ? "🔒 Live Launch Not Assigned (Admin has not assigned an employee yet)"
                  : `🔒 View Only (Only assigned employee ${assignedEmpName || projectObj?.assignedLiveEmployeeName ? `[${assignedEmpName || projectObj?.assignedLiveEmployeeName}]` : ''} can launch live)`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-outline-variant/30 rounded-lg font-bold text-xs hover:bg-surface-container transition-colors cursor-pointer text-on-surface"
            >
              Close
            </button>

            {canLaunchAndEdit && (
              <button
                type="button"
                onClick={handleToggleLaunchLive}
                disabled={isSaving || isLiveLaunched}
                className={`px-6 py-2 rounded-lg font-extrabold text-xs text-white shadow-lg transition-all flex items-center justify-center gap-2 ${
                  isLiveLaunched
                    ? "bg-emerald-600 shadow-emerald-600/20 opacity-90 cursor-not-allowed"
                    : "bg-red-600 hover:bg-red-700 active:scale-95 shadow-red-600/20 animate-pulse cursor-pointer"
                }`}
              >
                <Icon name={isLiveLaunched ? "check_circle" : "check"} size={18} />
                <span>{isSaving ? "Saving..." : isLiveLaunched ? "LIVE (Launched)" : "LAUNCH LIVE"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Stop Work / Set Pending Dialog */}
      {showStopModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-5 border border-outline-variant/30 space-y-4 animate-scale-up">
            <div className="flex justify-between items-center border-b border-outline-variant/20 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Icon name="pause_circle" size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-on-surface">Stop Live Launch Session</h4>
                  <p className="text-[11px] text-on-surface-variant">Update status and record to your TimeSheet</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStopModal(false)}
                className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Elapsed Time Banner */}
            <div className="p-3 bg-surface-container-low rounded-lg flex items-center justify-between">
              <span className="text-xs font-semibold text-on-surface-variant">Session Elapsed Time:</span>
              <span className="font-mono text-base font-black text-primary">
                {formatTimer(elapsedSeconds)}
              </span>
            </div>

            {/* Status Selection */}
            <div>
              <label className="text-xs font-bold text-on-surface block mb-1.5">
                Select Status to Save:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStopStatus("Pending")}
                  className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                    stopStatus === "Pending"
                      ? "bg-amber-50 border-amber-500 ring-2 ring-amber-500/20 text-amber-900"
                      : "bg-white border-outline-variant/30 text-on-surface hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Icon name="schedule" size={14} className={stopStatus === "Pending" ? "text-amber-600" : "text-slate-400"} />
                    Pending
                  </div>
                  <p className="text-[10px] text-on-surface-variant mt-0.5">
                    Will resume/continue work later
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStopStatus("Completed")}
                  className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                    stopStatus === "Completed"
                      ? "bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 text-emerald-900"
                      : "bg-white border-outline-variant/30 text-on-surface hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Icon name="check_circle" size={14} className={stopStatus === "Completed" ? "text-emerald-600" : "text-slate-400"} />
                    Completed
                  </div>
                  <p className="text-[10px] text-on-surface-variant mt-0.5">
                    Checklist work finished for this project
                  </p>
                </button>
              </div>
            </div>

            {/* Notes / Reason */}
            <div>
              <label className="text-xs font-bold text-on-surface block mb-1">
                Work Notes / Remarks (Optional):
              </label>
              <textarea
                rows={2}
                value={stopNotes}
                onChange={(e) => setStopNotes(e.target.value)}
                placeholder="e.g. Checked database migration and frontend build. Pending SSL renewal check."
                className="w-full px-3 py-2 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary resize-none"
              />
            </div>

            {/* Dialog Footer Actions */}
            <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant/20">
              <button
                type="button"
                onClick={() => setShowStopModal(false)}
                disabled={isTimeActionLoading}
                className="px-4 py-1.5 border border-outline-variant/30 rounded-lg text-xs font-bold text-on-surface hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStopWork}
                disabled={isTimeActionLoading}
                className="px-4 py-1.5 bg-primary text-white rounded-lg text-xs font-bold hover:brightness-110 shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Icon name="check" size={14} />
                <span>{isTimeActionLoading ? "Saving..." : "Save to TimeSheet"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectLiveChecklistModal;
