import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useParams, useNavigate, useLocation } from "react-router-dom";

import { useToast } from "../../../../context/ToastContext";

import { getProjectById, mapProjectToFrontend } from "../../../../api/projectService";


const ViewLogs = () => {
  const { projectId, moduleId, submoduleId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [submodule, setSubmodule] = useState(null);
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load Submodule and its Logs from backend
  useEffect(() => {
    const fetchSubmoduleAndLogs = async () => {
      try {
        setIsLoading(true);
        const res = await getProjectById(projectId);
        if (res.success && res.project) {
          const project = mapProjectToFrontend(res.project);

          // Find submodule across all modules
          let foundSub = null;
          if (project.modules) {
            for (const mod of project.modules) {
              const sub = mod.submodules?.find((s) => String(s.id) === String(submoduleId));
              if (sub) {
                foundSub = sub;
                break;
              }
            }
          }

          if (foundSub) {
            setSubmodule(foundSub);
            const rawLogs = foundSub.logs || foundSub.timeLogs || [];
            const getLogSortTime = (log) => {
              if (!log) return 0;
              if (log.createdAt) {
                const t = new Date(log.createdAt).getTime();
                if (!isNaN(t) && t > 0) return t;
              }
              if (log.startTime || log.startingTime) {
                const t = new Date(log.startTime || log.startingTime).getTime();
                if (!isNaN(t) && t > 0) return t;
              }
              if (log.endTime || log.endingTime) {
                const t = new Date(log.endTime || log.endingTime).getTime();
                if (!isNaN(t) && t > 0) return t;
              }
              if (log.date) {
                const t = new Date(log.date).getTime();
                if (!isNaN(t) && t > 0) return t;
              }
              const idStr = String(log._id || log.id || '');
              if (idStr.length === 24) {
                const t = parseInt(idStr.substring(0, 8), 16) * 1000;
                if (!isNaN(t) && t > 0) return t;
              }
              return 0;
            };

            const sortedLogs = [...rawLogs].sort((a, b) => {
              const timeA = getLogSortTime(a);
              const timeB = getLogSortTime(b);
              if (timeA !== timeB) {
                return timeB - timeA;
              }
              const createdAtA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
              const createdAtB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
              if (createdAtA !== createdAtB) {
                return createdAtB - createdAtA;
              }
              const dateA = a.startTime ? new Date(a.startTime).getTime() : (a.date ? new Date(a.date).getTime() : 0);
              const dateB = b.startTime ? new Date(b.startTime).getTime() : (b.date ? new Date(b.date).getTime() : 0);
              return dateB - dateA;
            });
            setLogs(sortedLogs);
          } else {
            toast.error("Submodule not found");
            navigate(`/admin/projects/${projectId}/modules/${moduleId}`);
          }
        } else {
          toast.error("Project not found");
          navigate("/admin/projects");
        }
      } catch (err) {
        console.error("Error loading submodule/logs:", err);
        toast.error("Failed to load time logs");
      } finally {
        setIsLoading(false);
      }
    };
    fetchSubmoduleAndLogs();
  }, [projectId, moduleId, submoduleId, navigate, toast]);

  // Helper to format date with time nicely
  const formatDateTime = (dateTimeString) => {
    if (!dateTimeString) return "Active / In Progress";
    const date = new Date(dateTimeString);
    if (isNaN(date.getTime())) return dateTimeString;

    const d = String(date.getDate()).padStart(2, "0");
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const y = date.getFullYear();

    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;
    const timeStr = `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;

    return `${d}-${m}-${y} ${timeStr}`;
  };

  const getLogMinutes = (start, end) => {
    if (!start || !end) return 0;
    const startDate = new Date(start);
    const endDate = new Date(end);
    const diffMs = endDate - startDate;
    if (isNaN(diffMs) || diffMs <= 0) return 0;
    startDate.setSeconds(0, 0);
    endDate.setSeconds(0, 0);
    const minuteDiff = Math.round((endDate - startDate) / 60000);
    return Math.max(1, minuteDiff);
  };

  // Helper to calculate and format duration
  const calculateDuration = (start, end) => {
    if (!start || !end) return "—";
    const diffMs = new Date(end) - new Date(start);
    if (isNaN(diffMs) || diffMs < 0) return "—";

    const diffMins = getLogMinutes(start, end);
    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;

    if (hours === 0) {
      return `${mins} min${mins !== 1 ? "s" : ""}`;
    }
    if (mins === 0) {
      return `${hours} hr${hours !== 1 ? "s" : ""}`;
    }
    return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 border-emerald-200 text-emerald-700";
      case "In Progress":
        return "bg-blue-50 border-blue-200 text-blue-700";
      case "Pending":
        return "bg-orange-50 border-orange-200 text-orange-700";
      case "On Hold":
        return "bg-amber-50 border-amber-200 text-amber-700";
      case "Not Started":
      default:
        return "bg-surface-container-high border-outline-variant/30 text-on-surface-variant";
    }
  };

  // Estimated duration from totalHours or start/end dates (excluding Sundays)
  const calculateEstimatedDuration = (sub) => {
    if (!sub) return "—";
    if (sub.totalHours) {
      const numHours = parseFloat(sub.totalHours);
      if (!isNaN(numHours) && numHours > 0) {
        return `${numHours} hrs`;
      }
    }

    const startDate = sub.estimatedStartDate || sub.startDate;
    const endDate = sub.estimatedEndDate || sub.endDate;

    if (!startDate || !endDate) {
      return "8 hours (Default)";
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start) || isNaN(end) || end < start) {
      return "—";
    }

    let days = 0;
    let current = new Date(start);
    while (current <= end) {
      if (current.getDay() !== 0) { // 0 is Sunday
        days++;
      }
      current.setDate(current.getDate() + 1);
    }
    const hours = days * 8;

    return `${hours} hrs (${days} day${days !== 1 ? "s" : ""})`;
  };

  // Total logged time
  const calculateTotalLoggedTime = (logs = []) => {
    const totalMinutes = logs.reduce((total, log) => {
      if (!log.startTime || !log.endTime) return total;
      return total + getLogMinutes(log.startTime, log.endTime);
    }, 0);

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (!hours) {
      return `${minutes} min${minutes !== 1 ? "s" : ""}`;
    }

    if (!minutes) {
      return `${hours} hr${hours !== 1 ? "s" : ""}`;
    }

    return `${hours} hr${hours !== 1 ? "s" : ""} ${minutes} min${minutes !== 1 ? "s" : ""}`;
  };

  const handleGoBack = () => {
    navigate(`/admin/projects/${projectId}/modules/${moduleId}`);
  };

  if (!submodule) return <div className="p-6 text-center text-on-surface">Loading submodule details...</div>;

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate("/admin/projects")}>Projects</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate(`/admin/projects/${projectId}/edit`)}>Edit Project</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate(`/admin/projects/${projectId}/modules/${moduleId}`)}>Sub-Modules</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">Logs</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">
            Sub-Module Time Logs
          </h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            Tracking time records for Sub-Module: <span className="font-bold text-primary">"{submodule.name}"</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleGoBack}
            className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Icon name="arrow_back" size={18} />
            Back to Sub-Modules
          </button>
        </div>
      </div>

      {/* Submodule Summary Card */}
      <div className="bg-white rounded-lg p-5 border border-outline-variant/30 shadow-sm grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <div>
          <span className="text-[11px] font-bold text-on-surface-variant/60 uppercase block">Submodule Name</span>
          <span className="text-sm font-semibold text-on-surface">{submodule.name}</span>
        </div>
        <div>
          <span className="text-[11px] font-bold text-on-surface-variant/60 uppercase block">Status</span>
          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border mt-0.5 ${getStatusColor(submodule.status || "Not Started")}`}>
            {submodule.status || "Not Started"}
          </span>
        </div>
        <div>
          <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block">
            Estimated Duration
          </span>

          <span className="text-sm font-bold text-primary block mt-1">
            {calculateEstimatedDuration(submodule)}
          </span>
        </div>

        <div>
          <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block">
            Actual Logged Time
          </span>

          <span className="text-sm font-bold text-primary block mt-1">
            {calculateTotalLoggedTime(logs)}
          </span>
        </div>
      </div>

      {/* Table list of logs */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                  S.No.
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Description / Work Logged
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                  Status
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[220px]">
                  Start Time
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[220px]">
                  End Time
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                  Duration
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={6}
                  message="Loading work logs..."
                  subMessage="Fetching logged developer time records."
                  icon="history"
                />
              ) : logs.length > 0 ? (
                logs.map((log, index) => {
                  const logStatus = log.status || (log.endTime ? "Completed" : log.startTime ? "In Progress" : "Pending");

                  return (
                    <tr key={log.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                      <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4 text-sm text-on-surface font-medium">
                        {log.description}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(logStatus)}`}>
                          {logStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant font-medium">
                        {formatDateTime(log.startTime)}
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant font-medium">
                        {formatDateTime(log.endTime)}
                      </td>
                      <td className="py-3 px-4 text-xs text-primary font-bold">
                        {calculateDuration(log.startTime, log.endTime)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                    No time logs recorded for this Sub-Module.
                  </td>
                </tr>
              )}
            </tbody>
            {logs.length > 0 && (
              <tfoot>
                <tr className="bg-surface-container/20 border-t border-outline-variant/30 font-bold">
                  <td colSpan="5" className="py-3 px-4 text-sm text-on-surface text-right">
                    Total Time Logged:
                  </td>
                  <td className="py-3 px-4 text-xs text-primary font-bold">
                    {calculateTotalLoggedTime(logs)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};

export default ViewLogs;