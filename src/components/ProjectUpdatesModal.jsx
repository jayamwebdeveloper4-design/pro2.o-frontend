import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon';
import { getProjectEmployeeUpdates, markProjectUpdatesRead } from '../api/projectService';
import { useToast } from '../context/ToastContext';

function ProjectUpdatesModal({ isOpen, onClose, project, onUpdatesRead }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [updatesData, setUpdatesData] = useState(null);
  const [activeTabEmpId, setActiveTabEmpId] = useState(null);

  useEffect(() => {
    if (isOpen && project?.id) {
      fetchUpdates();
    } else {
      setUpdatesData(null);
      setActiveTabEmpId(null);
    }
  }, [isOpen, project]);

  const fetchUpdates = async () => {
    setLoading(true);
    try {
      const res = await getProjectEmployeeUpdates(project.id);
      if (res.success) {
        setUpdatesData(res);
        if (res.employees && res.employees.length > 0) {
          setActiveTabEmpId(res.employees[0].employeeId);
        }
      }
    } catch (err) {
      console.error("Failed to fetch project updates:", err);
      toast.error("Failed to load project updates");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTab = async (empId) => {
    setActiveTabEmpId(empId);
    // Mark this employee's updates as read when admin clicks their tab
    try {
      await markProjectUpdatesRead(project.id, empId);
      setUpdatesData(prev => {
        if (!prev) return prev;
        let empUnread = 0;
        const updatedEmployees = prev.employees.map(emp => {
          if (emp.employeeId === empId) {
            empUnread = emp.unreadCount;
            return {
              ...emp,
              unreadCount: 0,
              updates: emp.updates.map(u => ({ ...u, isReadByAdmin: true }))
            };
          }
          return emp;
        });
        const newTotalUnread = Math.max(0, prev.totalUnread - empUnread);
        if (onUpdatesRead) onUpdatesRead(project.id, newTotalUnread);
        return {
          ...prev,
          totalUnread: newTotalUnread,
          employees: updatedEmployees
        };
      });
    } catch (e) {
      console.error("Failed to mark employee updates read:", e);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markProjectUpdatesRead(project.id);
      setUpdatesData(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          totalUnread: 0,
          employees: prev.employees.map(emp => ({
            ...emp,
            unreadCount: 0,
            updates: emp.updates.map(u => ({ ...u, isReadByAdmin: true }))
          }))
        };
      });
      if (onUpdatesRead) onUpdatesRead(project.id, 0);
      toast.success("All updates marked as read");
    } catch (e) {
      toast.error("Failed to mark all updates as read");
    }
  };

  if (!isOpen || !project) return null;

  const currentEmpData = updatesData?.employees?.find(e => e.employeeId === activeTabEmpId) || updatesData?.employees?.[0];

  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    try {
      const d = new Date(timeStr);
      if (isNaN(d.getTime())) return timeStr;
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
    } catch (e) {
      return timeStr;
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Launch':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Pause':
      default:
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-outline-variant/30 w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-outline-variant/20 bg-surface-container-lowest flex-shrink-0">
          <div className="px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                <Icon name="person" size={22} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
                  Project Updates: <span className="text-primary">{project.name}</span>
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Employee work logs, module updates and status completion
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {updatesData?.totalUnread > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Icon name="done_all" size={16} />
                  Mark All Read
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
          </div>

          {/* Employee Tabs Bar */}
          {!loading && updatesData?.employees && updatesData.employees.length > 0 && (
            <div className="bg-slate-100/80 px-6 pt-2 flex items-center gap-2 overflow-x-auto no-scrollbar border-t border-slate-200/60">
              {updatesData.employees.map((emp) => {
                const isActive = emp.employeeId === (currentEmpData?.employeeId);
                return (
                  <button
                    key={emp.employeeId}
                    type="button"
                    onClick={() => handleSelectTab(emp.employeeId)}
                    className={`px-4 py-2 rounded-t-xl font-bold text-xs transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer relative -mb-px ${isActive
                      ? 'bg-white text-primary border-t-2 border-primary border-x border-slate-200 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                      }`}
                  >
                    <div className="w-5 h-5 rounded-full bg-primary/10 text-primary font-bold text-[10px] flex items-center justify-center uppercase overflow-hidden flex-shrink-0">
                      {emp.photo ? (
                        <img
                          src={emp.photo.startsWith('http://') || emp.photo.startsWith('https://') || emp.photo.startsWith('data:')
                            ? emp.photo
                            : `${(import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000').replace(/\/+$/, '')}${emp.photo.startsWith('/') ? '' : '/'}${emp.photo}`
                          }
                          alt={emp.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.style.display = 'none';
                            if (e.target.nextSibling) {
                              e.target.nextSibling.style.display = 'block';
                            }
                          }}
                        />
                      ) : null}
                      <span style={{ display: emp.photo ? 'none' : 'block' }}>
                        {emp.name ? emp.name.charAt(0) : '?'}
                      </span>
                    </div>
                    <span>{emp.name}</span>
                    {emp.unreadCount > 0 && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-3 text-on-surface-variant">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
            <p className="text-sm font-medium">Loading employee updates...</p>
          </div>
        ) : !updatesData?.employees || updatesData.employees.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center gap-2 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
              <Icon name="assignment_late" size={28} />
            </div>
            <h3 className="font-bold text-on-surface text-base">No Updates Found</h3>
            <p className="text-xs text-on-surface-variant max-w-[380px]">
              There are no timesheet logs or task updates recorded by employees for this project yet.
            </p>
          </div>
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden">

            {/* Selected Employee Updates Content */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {currentEmpData && (
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  {currentEmpData.id ? (
                    <a
                      href={`/admin/employees/${currentEmpData.id}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        onClose();
                        navigate(`/admin/employees/${currentEmpData.id}`);
                      }}
                      className="flex items-center gap-3 cursor-pointer group/emp"
                      title={`View ${currentEmpData.name}'s profile`}
                    >
                      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center uppercase overflow-hidden border border-primary/20 flex-shrink-0 group-hover/emp:scale-105 transition-transform">
                        {currentEmpData.photo ? (
                          <img
                            src={currentEmpData.photo.startsWith('http://') || currentEmpData.photo.startsWith('https://') || currentEmpData.photo.startsWith('data:')
                              ? currentEmpData.photo
                              : `${(import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000').replace(/\/+$/, '')}${currentEmpData.photo.startsWith('/') ? '' : '/'}${currentEmpData.photo}`
                            }
                            alt={currentEmpData.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.style.display = 'none';
                              if (e.target.nextSibling) {
                                e.target.nextSibling.style.display = 'block';
                              }
                            }}
                          />
                        ) : null}
                        <span style={{ display: currentEmpData.photo ? 'none' : 'block' }}>
                          {currentEmpData.name ? currentEmpData.name.charAt(0) : '?'}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-on-surface group-hover/emp:text-primary group-hover/emp:underline transition-colors">{currentEmpData.name}</h4>
                        <p className="text-[11px] text-on-surface-variant">{currentEmpData.position || currentEmpData.email}</p>
                      </div>
                    </a>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center uppercase overflow-hidden border border-primary/20 flex-shrink-0">
                        {currentEmpData.photo ? (
                          <img
                            src={currentEmpData.photo.startsWith('http://') || currentEmpData.photo.startsWith('https://') || currentEmpData.photo.startsWith('data:')
                              ? currentEmpData.photo
                              : `${(import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000').replace(/\/+$/, '')}${currentEmpData.photo.startsWith('/') ? '' : '/'}${currentEmpData.photo}`
                            }
                            alt={currentEmpData.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.style.display = 'none';
                              if (e.target.nextSibling) {
                                e.target.nextSibling.style.display = 'block';
                              }
                            }}
                          />
                        ) : null}
                        <span style={{ display: currentEmpData.photo ? 'none' : 'block' }}>
                          {currentEmpData.name ? currentEmpData.name.charAt(0) : '?'}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-on-surface">{currentEmpData.name}</h4>
                        <p className="text-[11px] text-on-surface-variant">{currentEmpData.position || currentEmpData.email}</p>
                      </div>
                    </div>
                  )}
                  <span className="text-xs text-slate-500 font-semibold bg-slate-100 px-3 py-1 rounded-full">
                    {currentEmpData.updates.length} Total Logs
                  </span>
                </div>
              )}

              {currentEmpData?.updates && currentEmpData.updates.length > 0 ? (
                <div className="space-y-3">
                  {currentEmpData.updates.map((update, idx) => (
                    <div
                      key={update.entryId || idx}
                      className={`p-4 rounded-xl border transition-all ${!update.isReadByAdmin
                        ? 'bg-amber-50/40 border-amber-200/80 shadow-xs'
                        : 'bg-surface-container-lowest border-outline-variant/30 hover:border-outline-variant/60'
                        }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-md">
                            Module: {update.moduleName}
                          </span>
                          {update.subModuleName && (
                            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md">
                              Submodule: {update.subModuleName}
                            </span>
                          )}
                          {!update.isReadByAdmin && (
                            <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 uppercase tracking-wider">
                              New
                            </span>
                          )}
                        </div>

                        {/* Status Badge */}
                        <span className={`text-[11px] font-bold px-3 py-1 rounded-full border ${getStatusBadgeClass(update.status)}`}>
                          {update.status}
                        </span>
                      </div>

                      {/* Task Description */}
                      <p className="text-sm font-medium text-on-surface mb-3 leading-relaxed">
                        {update.taskDetails}
                      </p>

                      {/* Footer Timestamps */}
                      <div className="flex items-center justify-between text-xs text-on-surface-variant pt-2 border-t border-slate-100/80 font-medium">
                        <div className="flex items-center gap-4">
                          <span className="flex items-center gap-1">
                            <Icon name="calendar_today" size={14} className="text-slate-400" />
                            {formatDate(update.workDate || update.updatedAt)}
                          </span>
                          {(update.startTime || update.endTime) && (
                            <span className="flex items-center gap-1">
                              <Icon name="schedule" size={14} className="text-slate-400" />
                              {formatTime(update.startTime)} - {formatTime(update.endTime)}
                            </span>
                          )}
                        </div>

                        {update.totalMinutes > 0 && (
                          <span className="font-bold text-slate-700">
                            Duration: {Math.floor(update.totalMinutes / 60)}h {update.totalMinutes % 60}m
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-slate-500 font-medium">
                  No work entries recorded for this employee.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ProjectUpdatesModal;
