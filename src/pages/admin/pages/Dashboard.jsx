import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useToast } from '../../../context/ToastContext';
import { getAdminDashboard, getAdminDashboardCompletedProjects } from '../../../api/adminService';
import { formatDateOnly } from '../../../utils/dateFormatter';
import DateRangePicker from '../../../components/DateRangePicker';

function Dashboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const user = useSelector((state) => state.auth.user);
  const isAdmin = user?.role === 'admin';
  const canViewProjects = isAdmin || !!user?.permissions?.projects?.view;
  const canEditProjects = isAdmin || !!user?.permissions?.projects?.edit;

  const [completedProjects, setCompletedProjects] = useState(0);
  const [inProgressProjects, setInProgressProjects] = useState(0);
  const [pendingProjects, setPendingProjects] = useState(0);
  const [onHoldProjects, setOnHoldProjects] = useState(0);
  const [notStartedProjects, setNotStartedProjects] = useState(0);
  const [overallProgress, setOverallProgress] = useState(0.0);

  const [projectList, setProjectList] = useState([]);
  const [completedProjectsList, setCompletedProjectsList] = useState([]);
  const [isLoadingCompleted, setIsLoadingCompleted] = useState(false);
  const [projectTypeStats, setProjectTypeStats] = useState([]);
  const [monthlyStats, setMonthlyStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeStatusFilter, setActiveStatusFilter] = useState('ALL');
  const projectsSectionRef = useRef(null);

  // Statistics modal & filtering state
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL');
  const [selectedMonthFilter, setSelectedMonthFilter] = useState('ALL');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');

  const runCountersAnimation = (
    targetCompleted = 0,
    targetInProgress = 0,
    targetPending = 0,
    targetOnHold = 0,
    targetNotStarted = 0,
    targetProgress = 0.0
  ) => {
    setCompletedProjects(0);
    setInProgressProjects(0);
    setPendingProjects(0);
    setOnHoldProjects(0);
    setNotStartedProjects(0);
    setOverallProgress(0.0);

    const duration = 800; // ms
    const frameRate = 60;
    const totalFrames = (duration / 1000) * frameRate;
    let currentFrame = 0;

    const timer = setInterval(() => {
      currentFrame++;
      const ratio = currentFrame / totalFrames;

      setCompletedProjects(Math.min(targetCompleted, Math.round(targetCompleted * ratio)));
      setInProgressProjects(Math.min(targetInProgress, Math.round(targetInProgress * ratio)));
      setPendingProjects(Math.min(targetPending, Math.round(targetPending * ratio)));
      setOnHoldProjects(Math.min(targetOnHold, Math.round(targetOnHold * ratio)));
      setNotStartedProjects(Math.min(targetNotStarted, Math.round(targetNotStarted * ratio)));
      setOverallProgress(Math.min(targetProgress, parseFloat((targetProgress * ratio).toFixed(1))));

      if (currentFrame >= totalFrames) {
        clearInterval(timer);
        setCompletedProjects(targetCompleted);
        setInProgressProjects(targetInProgress);
        setPendingProjects(targetPending);
        setOnHoldProjects(targetOnHold);
        setNotStartedProjects(targetNotStarted);
        setOverallProgress(targetProgress);
      }
    }, 1000 / frameRate);
  };

  const fetchDashboardData = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        toast.info('Refreshed dashboard metrics');
      }
      setLoading(true);
      const res = await getAdminDashboard();
      if (res && res.success) {
        setProjectList(res.projectList || []);
        setProjectTypeStats(res.projectTypeStats || []);
        setMonthlyStats(res.monthlyStats || []);

        runCountersAnimation(
          res.completedProjects || 0,
          res.inProgressProjects || 0,
          res.pendingProjects || 0,
          res.onHoldProjects || 0,
          res.notStartedProjects || 0,
          res.overallProgress || 0.0
        );
      } else {
        toast.error(res?.message || 'Failed to fetch dashboard data');
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleSelectStatusTab = async (tab) => {
    setActiveStatusFilter(tab);
    if (tab === 'COMPLETED' && completedProjectsList.length === 0) {
      try {
        setIsLoadingCompleted(true);
        const res = await getAdminDashboardCompletedProjects();
        if (res && res.success) {
          setCompletedProjectsList(res.completedProjects || []);
        } else {
          toast.error(res?.message || 'Failed to fetch completed projects');
        }
      } catch (err) {
        console.error(err);
        toast.error('Failed to fetch completed projects');
      } finally {
        setIsLoadingCompleted(false);
      }
    }
  };

  const handleStatCardClick = (tab) => {
    handleSelectStatusTab(tab);
    if (projectsSectionRef.current) {
      projectsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleRefresh = async () => {
    setCompletedProjectsList([]);
    await fetchDashboardData(true);
    if (activeStatusFilter === 'COMPLETED') {
      try {
        setIsLoadingCompleted(true);
        const res = await getAdminDashboardCompletedProjects();
        if (res && res.success) {
          setCompletedProjectsList(res.completedProjects || []);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoadingCompleted(false);
      }
    }
  };

  // Filtered projects for Statistics Modal
  const modalFilteredProjects = projectList.filter((p) => {
    const pType = (p.projectType || 'Unassigned').trim();
    const pStatus = (p.projectStatus || 'Not Started').trim().toLowerCase();

    const matchesType = selectedTypeFilter === 'ALL' || pType === selectedTypeFilter;

    let matchesStatus = true;
    if (selectedStatusFilter !== 'ALL') {
      const targetS = selectedStatusFilter.toLowerCase();
      if (targetS === 'completed') matchesStatus = pStatus === 'completed';
      else if (targetS === 'in progress') matchesStatus = pStatus === 'in progress' || pStatus === 'in-progress';
      else if (targetS === 'pending') matchesStatus = pStatus === 'pending';
      else if (targetS === 'on hold') matchesStatus = pStatus === 'on hold' || pStatus === 'hold';
      else if (targetS === 'not started') matchesStatus = pStatus === 'not started' || pStatus === 'notstarted';
    }

    let matchesMonth = true;
    if (selectedMonthFilter !== 'ALL') {
      const pDate = p.endDate || p.createdAt || p.updatedAt;
      if (pDate) {
        const d = new Date(pDate);
        const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        matchesMonth = monthKey === selectedMonthFilter;
      }
    }

    let matchesDateRange = true;
    if (startDateFilter || endDateFilter) {
      const pDateRaw = p.endDate || p.createdAt || p.updatedAt;
      if (pDateRaw) {
        const pDate = new Date(pDateRaw).toISOString().split('T')[0];
        if (startDateFilter && pDate < startDateFilter) matchesDateRange = false;
        if (endDateFilter && pDate > endDateFilter) matchesDateRange = false;
      } else {
        matchesDateRange = false;
      }
    }

    return matchesType && matchesStatus && matchesMonth && matchesDateRange;
  });

  // Filter active/non-completed projects for the dashboard grid (In Progress, Pending, On Hold, Not Started)
  const displayedActiveProjects = projectList.filter((project) => {
    const sLower = (project.projectStatus || '').trim().toLowerCase();
    const isCompleted = sLower === 'completed' || Boolean(project.isDirectCompleted);
    if (isCompleted) return false;

    if (activeStatusFilter === 'IN_PROGRESS') return sLower === 'in progress' || sLower === 'in-progress';
    if (activeStatusFilter === 'PENDING') return sLower === 'pending';
    if (activeStatusFilter === 'ON_HOLD') return sLower === 'on hold' || sLower === 'hold';
    if (activeStatusFilter === 'NOT_STARTED') return sLower === 'not started' || sLower === 'notstarted' || !sLower;
    return true;
  });

  // When 'COMPLETED' tab is active, display lazily loaded completed projects; otherwise display active projects
  const displayedProjects = activeStatusFilter === 'COMPLETED'
    ? completedProjectsList
    : displayedActiveProjects;

  // Calculate max project count for monthly graph bar scaling
  const maxMonthlyCount = Math.max(...monthlyStats.map((m) => m.total || 0), 1);

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <div className="text-center">
          <div className="animate-spin inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full mb-4"></div>
          <p className="text-on-surface-variant font-medium">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Dashboard</h2>
            <FrequentlyAccessedStar
              name="Dashboard"
              path="/admin/dashboard"
              icon="dashboard_customize"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">Overview of metrics, statistics, and active projects.</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Statistics Button */}
          {canViewProjects && (
            <button
              onClick={() => setIsStatsModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg font-bold text-xs hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-emerald-600/10"
            >
              <Icon name="analytics" size={18} />
              Project Statistics
            </button>
          )}
          <button
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10"
          >
            <Icon name="refresh" size={16} />
            Refresh
          </button>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Completed Projects */}
        <div
          onClick={() => handleStatCardClick('COMPLETED')}
          className={`p-6 rounded-lg shadow-lg relative overflow-hidden group cursor-pointer transition-all duration-300 h-[110px] flex flex-col justify-between text-white select-none hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99] ${
            activeStatusFilter === 'COMPLETED'
              ? 'bg-emerald-700 ring-4 ring-emerald-300/60 shadow-emerald-700/20'
              : 'bg-primary shadow-primary/10'
          }`}
          title="Click to view Completed Projects"
        >
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">Completed Projects</span>
            <Icon name="check_circle" size={24} className="text-white" />
          </div>
          <div className="relative z-10 flex items-baseline justify-between">
            <span className="text-3xl font-bold transition-all duration-300">{completedProjects}</span>
            <span className="text-[11px] font-semibold text-white/85 bg-white/20 px-2 py-0.5 rounded-full">
              {activeStatusFilter === 'COMPLETED' ? 'Selected' : 'Click to view'}
            </span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="check_circle" size={120} />
          </div>
        </div>

        {/* In Progress Projects */}
        <div
          onClick={() => handleStatCardClick('IN_PROGRESS')}
          className={`p-6 rounded-lg shadow-lg relative overflow-hidden group cursor-pointer transition-all duration-300 h-[110px] flex flex-col justify-between text-white select-none hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99] ${
            activeStatusFilter === 'IN_PROGRESS'
              ? 'bg-blue-700 ring-4 ring-blue-300/60 shadow-blue-700/20'
              : 'bg-primary shadow-primary/10'
          }`}
          title="Click to view In Progress Projects"
        >
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">In Progress Projects</span>
            <Icon name="hourglass_empty" size={24} className="text-white" />
          </div>
          <div className="relative z-10 flex items-baseline justify-between">
            <span className="text-3xl font-bold transition-all duration-300">{inProgressProjects}</span>
            <span className="text-[11px] font-semibold text-white/85 bg-white/20 px-2 py-0.5 rounded-full">
              {activeStatusFilter === 'IN_PROGRESS' ? 'Selected' : 'Click to view'}
            </span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="hourglass_empty" size={120} />
          </div>
        </div>

        {/* Not Started Projects */}
        <div
          onClick={() => handleStatCardClick('NOT_STARTED')}
          className={`p-6 rounded-lg shadow-lg relative overflow-hidden group cursor-pointer transition-all duration-300 h-[110px] flex flex-col justify-between text-white select-none hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99] ${
            activeStatusFilter === 'NOT_STARTED'
              ? 'bg-slate-800 ring-4 ring-slate-300/60 shadow-slate-800/20'
              : 'bg-primary shadow-primary/10'
          }`}
          title="Click to view Not Started Projects"
        >
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">Not Started Projects</span>
            <Icon name="pending" size={24} className="text-white" />
          </div>
          <div className="relative z-10 flex items-baseline justify-between">
            <span className="text-3xl font-bold transition-all duration-300">{notStartedProjects}</span>
            <span className="text-[11px] font-semibold text-white/85 bg-white/20 px-2 py-0.5 rounded-full">
              {activeStatusFilter === 'NOT_STARTED' ? 'Selected' : 'Click to view'}
            </span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="pending" size={120} />
          </div>
        </div>

        {/* Overall Progress */}
        <div
          onClick={() => handleStatCardClick('ALL')}
          className={`p-6 rounded-lg shadow-lg relative overflow-hidden group cursor-pointer transition-all duration-300 h-[110px] flex flex-col justify-between text-white select-none hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99] ${
            activeStatusFilter === 'ALL'
              ? 'bg-primary ring-4 ring-primary/40 shadow-primary/20'
              : 'bg-primary shadow-primary/10'
          }`}
          title="Click to view All Active Projects"
        >
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">Overall Progress</span>
            <Icon name="trending_up" size={24} className="text-white" />
          </div>
          <div className="relative z-10 flex items-baseline justify-between">
            <span className="text-3xl font-bold transition-all duration-300">{overallProgress.toFixed(1)}%</span>
            <span className="text-[11px] font-semibold text-white/85 bg-white/20 px-2 py-0.5 rounded-full">
              {activeStatusFilter === 'ALL' ? 'All Active' : 'Reset view'}
            </span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="trending_up" size={120} />
          </div>
        </div>
      </div>

      {/* Project Grid Section */}
      <div ref={projectsSectionRef} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 scroll-mt-6">
        <div>
          <h3 className="text-title-md font-title-md text-on-surface">
            {activeStatusFilter === 'COMPLETED' ? 'Completed Projects' : 'Active Projects'}
          </h3>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {activeStatusFilter === 'COMPLETED'
              ? `Overview of completed projects (${displayedProjects.length})`
              : `Overview of ongoing, pending, on-hold, and not started projects (${displayedProjects.length})`}
          </p>
        </div>

        {/* Status Filter Pills */}
        <div className="inline-flex p-1 bg-surface-container rounded-xl border border-outline-variant/30 text-xs font-semibold overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => handleSelectStatusTab('ALL')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              activeStatusFilter === 'ALL'
                ? 'bg-primary text-white shadow-sm font-bold'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
            }`}
          >
            All Active ({projectList.filter(p => (p.projectStatus || '').toLowerCase() !== 'completed' && !p.isDirectCompleted).length})
          </button>
          <button
            type="button"
            onClick={() => handleSelectStatusTab('IN_PROGRESS')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeStatusFilter === 'IN_PROGRESS'
                ? 'bg-blue-600 text-white shadow-sm font-bold'
                : 'text-on-surface-variant hover:text-blue-700 hover:bg-surface-container-high'
            }`}
          >
            <span>In Progress</span>
            {inProgressProjects > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeStatusFilter === 'IN_PROGRESS' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'}`}>
                {inProgressProjects}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleSelectStatusTab('PENDING')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeStatusFilter === 'PENDING'
                ? 'bg-amber-600 text-white shadow-sm font-bold'
                : 'text-on-surface-variant hover:text-amber-700 hover:bg-surface-container-high'
            }`}
          >
            <span>Pending</span>
            {pendingProjects > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeStatusFilter === 'PENDING' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'}`}>
                {pendingProjects}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleSelectStatusTab('ON_HOLD')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeStatusFilter === 'ON_HOLD'
                ? 'bg-rose-600 text-white shadow-sm font-bold'
                : 'text-on-surface-variant hover:text-rose-700 hover:bg-surface-container-high'
            }`}
          >
            <span>On Hold</span>
            {onHoldProjects > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeStatusFilter === 'ON_HOLD' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-800'}`}>
                {onHoldProjects}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleSelectStatusTab('NOT_STARTED')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeStatusFilter === 'NOT_STARTED'
                ? 'bg-slate-700 text-white shadow-sm font-bold'
                : 'text-on-surface-variant hover:text-slate-800 hover:bg-surface-container-high'
            }`}
          >
            <span>Not Started</span>
            {notStartedProjects > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeStatusFilter === 'NOT_STARTED' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'}`}>
                {notStartedProjects}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleSelectStatusTab('COMPLETED')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeStatusFilter === 'COMPLETED'
                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                : 'text-on-surface-variant hover:text-emerald-700 hover:bg-surface-container-high'
            }`}
          >
            <span>Completed</span>
            {completedProjects > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeStatusFilter === 'COMPLETED' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                {completedProjects}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {!canViewProjects ? (
          <div className="col-span-full py-12 text-center text-sm text-on-surface-variant font-medium bg-white rounded-lg border border-outline-variant/20 shadow-sm flex flex-col items-center justify-center gap-2">
            <Icon name="lock" size={32} className="text-on-surface-variant/40" />
            <span>You do not have permission to view projects.</span>
          </div>
        ) : activeStatusFilter === 'COMPLETED' && isLoadingCompleted ? (
          <div className="col-span-full py-16 text-center text-sm text-on-surface-variant font-medium bg-white rounded-lg border border-outline-variant/20 shadow-sm flex flex-col items-center justify-center gap-3">
            <div className="animate-spin inline-block w-8 h-8 border-4 border-emerald-500/20 border-t-emerald-600 rounded-full"></div>
            <span className="font-semibold text-emerald-800">Fetching completed projects from server...</span>
          </div>
        ) : displayedProjects && displayedProjects.length > 0 ? (
          displayedProjects.map((project, index) => {
            const strokeDashoffset = 251.2 - (251.2 * (project.percentage || 0)) / 100;
            const pId = project.id || project._id;
            const st = (project.projectStatus || 'Not Started').trim();
            const stLower = st.toLowerCase();
            const isCompletedProject = stLower === "completed" || Boolean(project.isDirectCompleted);
            const displayStatus = isCompletedProject ? "Completed" : st;

            let badgeColor = "bg-slate-100 text-slate-700 border-slate-200";
            if (isCompletedProject) {
              badgeColor = "bg-emerald-50 text-emerald-700 border-emerald-200";
            } else if (stLower === "in progress" || stLower === "in-progress") {
              badgeColor = "bg-blue-50 text-blue-700 border-blue-200";
            } else if (stLower === "pending") {
              badgeColor = "bg-amber-50 text-amber-700 border-amber-200";
            } else if (stLower === "on hold" || stLower === "hold") {
              badgeColor = "bg-rose-50 text-rose-700 border-rose-200";
            } else if (stLower === "not started" || stLower === "notstarted") {
              badgeColor = "bg-slate-100 text-slate-600 border-slate-200";
            }

            return (
              <div key={pId || index} className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/30 hover:shadow-md transition-all duration-300 group flex flex-col items-center text-center relative">
                {/* Status Header */}
                <div className="w-full flex justify-between items-center mb-4 text-xs">
                  {project.projectType ? (
                    <span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-semibold text-[10px]">
                      {project.projectType}
                    </span>
                  ) : <span></span>}
                  <span className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] border ${badgeColor}`}>
                    {displayStatus}
                  </span>
                </div>

                {/* Project Image */}
                <div className="w-20 h-20 mb-4 flex items-center justify-center bg-surface-bright rounded-xl p-3 shadow-inner relative">
                  {project.projectImage ? (
                    <img
                      alt={`${project.projectName} logo`}
                      className="max-w-full max-h-full object-contain"
                      src={project.projectImage.startsWith("http") ? project.projectImage : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${project.projectImage}`}
                    />
                  ) : (
                    <Icon name="business_center" size={40} className="text-on-surface-variant/40" />
                  )}
                </div>

                {/* Project Title */}
                <h4
                  onClick={() => pId && navigate(`/admin/projects/${pId}`)}
                  className="text-title-md font-bold text-on-surface mb-1 truncate w-full cursor-pointer hover:text-primary transition-colors"
                  title={project.projectName}
                >
                  {project.projectName}
                </h4>

                {/* End Date / Deadline */}
                <p className="text-xs text-on-surface-variant font-medium mb-4 flex items-center gap-1 justify-center">
                  <Icon name="event" size={16} className="text-primary" />
                  <span>End Date: <strong>{project.endDate ? formatDateOnly(project.endDate) : 'N/A'}</strong></span>
                </p>

                {/* Circular Progress */}
                <div className="relative w-28 h-28 mb-6">
                  <svg className="w-full h-full rotate-[-90deg]" viewBox="0 0 100 100">
                    <circle className="text-surface-container stroke-current" cx="50" cy="50" fill="transparent" r="40" strokeWidth="8"></circle>
                    <circle
                      className={`${isCompletedProject ? 'text-emerald-500' : 'text-primary'} stroke-current`}
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="40"
                      strokeLinecap="round"
                      strokeWidth="8"
                      style={{ strokeDasharray: '251.2', strokeDashoffset: `${strokeDashoffset}` }}
                    ></circle>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-headline-md font-bold text-on-surface">{isCompletedProject ? 100 : (project.percentage || 0)}%</span>
                  </div>
                </div>

                {/* Modules & Sub-modules */}
                <div className="grid grid-cols-2 w-full pt-4 border-t border-outline-variant/30 gap-2 text-xs mb-4">
                  <div>
                    <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-widest">Modules</p>
                    <p className="text-body-md font-bold text-on-surface">{project.completedModules}/{project.totalModules}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-widest">Sub-Modules</p>
                    <p className="text-body-md font-bold text-on-surface">{project.completedSubModules}/{project.totalSubModules}</p>
                  </div>
                </div>

                {/* View / Edit Actions */}
                <div className="flex gap-2 w-full pt-3 border-t border-outline-variant/20">
                  <button
                    onClick={() => pId && navigate(`/admin/projects/${pId}`)}
                    className="flex-1 py-1.5 px-3 bg-primary/10 hover:bg-primary hover:text-white text-primary text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Icon name="visibility" size={16} />
                    View
                  </button>
                  {canEditProjects ? (
                    <button
                      onClick={() => pId && navigate(`/admin/projects/${pId}/edit`)}
                      className="flex-1 py-1.5 px-3 border border-outline-variant/40 hover:bg-surface-container text-on-surface text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Icon name="edit" size={16} />
                      Edit
                    </button>
                  ) : (
                    <button
                      disabled
                      className="flex-1 py-1.5 px-3 border border-outline-variant/20 text-on-surface/40 text-xs font-bold rounded-lg cursor-not-allowed flex items-center justify-center gap-1 opacity-50"
                      title="You do not have permission to edit projects"
                    >
                      <Icon name="edit" size={16} />
                      Edit
                    </button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="col-span-full py-12 text-center text-sm text-on-surface-variant font-medium bg-white rounded-lg border border-outline-variant/20 shadow-sm">
            {activeStatusFilter === 'COMPLETED'
              ? 'No completed projects found.'
              : activeStatusFilter !== 'ALL'
                ? `No active projects found with status "${activeStatusFilter}".`
                : 'No active projects available.'}
          </div>
        )}
      </div>

      {/* PROJECT STATISTICS MODAL */}
      {isStatsModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setIsStatsModalOpen(false)}
          />
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30 animate-toast-in">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-emerald-50 to-transparent flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-sm">
                  <Icon name="bar_chart" size={20} />
                </div>
                <div>
                  <h3 className="text-title-md font-bold text-slate-800">
                    Project Statistics & Analytics
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Breakdown of project types, monthly completion trends, and project status lists.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsStatsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              {/* 1. PROJECT TYPES OVERVIEW CARDS */}
              <div>
                <h4 className="text-sm font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Icon name="widgets" size={16} className="text-emerald-600" />
                  Project Types Breakdown
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {projectTypeStats.length > 0 ? (
                    projectTypeStats.map((t) => (
                      <div
                        key={t.projectType}
                        onClick={() => {
                          setSelectedTypeFilter(t.projectType);
                        }}
                        className={`p-4 rounded-xl border transition-all cursor-pointer ${selectedTypeFilter === t.projectType
                            ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm'
                            : 'bg-surface-container-lowest border-outline-variant/30 hover:border-emerald-300 hover:shadow-sm'
                          }`}
                      >
                        <div className="flex justify-between items-center mb-2">
                          <span className="font-bold text-sm text-slate-800 truncate" title={t.projectType}>
                            {t.projectType}
                          </span>
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-extrabold text-xs rounded-full">
                            {t.total}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTypeFilter(t.projectType);
                              setSelectedStatusFilter('Completed');
                            }}
                            className={`flex justify-between p-1 rounded hover:bg-emerald-100/60 cursor-pointer transition-colors ${selectedTypeFilter === t.projectType && selectedStatusFilter === 'Completed' ? 'bg-emerald-100 font-bold' : ''
                              }`}
                          >
                            <span>Completed:</span>
                            <strong className="text-emerald-700">{t.completed}</strong>
                          </div>
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTypeFilter(t.projectType);
                              setSelectedStatusFilter('In Progress');
                            }}
                            className={`flex justify-between p-1 rounded hover:bg-blue-100/60 cursor-pointer transition-colors ${selectedTypeFilter === t.projectType && selectedStatusFilter === 'In Progress' ? 'bg-blue-100 font-bold' : ''
                              }`}
                          >
                            <span>In Progress:</span>
                            <strong className="text-blue-700">{t.inProgress}</strong>
                          </div>
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTypeFilter(t.projectType);
                              setSelectedStatusFilter('Pending');
                            }}
                            className={`flex justify-between p-1 rounded hover:bg-amber-100/60 cursor-pointer transition-colors ${selectedTypeFilter === t.projectType && selectedStatusFilter === 'Pending' ? 'bg-amber-100 font-bold' : ''
                              }`}
                          >
                            <span>Pending:</span>
                            <strong className="text-amber-700">{t.pending}</strong>
                          </div>
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTypeFilter(t.projectType);
                              setSelectedStatusFilter('Not Started');
                            }}
                            className={`flex justify-between p-1 rounded hover:bg-slate-200/60 cursor-pointer transition-colors ${selectedTypeFilter === t.projectType && selectedStatusFilter === 'Not Started' ? 'bg-slate-200 font-bold' : ''
                              }`}
                          >
                            <span>Not Started:</span>
                            <strong className="text-slate-500">{t.notStarted}</strong>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-4 text-center text-xs text-slate-400">
                      No project types available.
                    </div>
                  )}
                </div>
              </div>

              {/* 2. MONTHLY COMPLETION GRAPH */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200/80">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <Icon name="show_chart" size={18} className="text-emerald-600" />
                    Monthly Project Completion & Activity Trend
                  </h4>
                  <span className="text-xs text-slate-500 font-medium">
                    Visual representation of projects by month
                  </span>
                </div>

                {monthlyStats.length > 0 ? (
                  <div className="space-y-3 pt-2">
                    <div className="grid grid-cols-12 gap-2 items-end h-44 pt-6 pb-2 border-b border-slate-300">
                      {monthlyStats.map((m) => {
                        const totalHeight = Math.max(10, Math.round((m.total / maxMonthlyCount) * 100));
                        const compHeight = Math.max(4, Math.round((m.completed / maxMonthlyCount) * 100));
                        const isSelected = selectedMonthFilter === m.monthKey;

                        return (
                          <div
                            key={m.monthKey}
                            onClick={() => setSelectedMonthFilter(isSelected ? 'ALL' : m.monthKey)}
                            className={`flex flex-col items-center gap-1 cursor-pointer group h-full justify-end`}
                            title={`${m.monthLabel}: ${m.completed} Completed / ${m.total} Total`}
                          >
                            <span className="text-[10px] font-bold text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity">
                              {m.completed}/{m.total}
                            </span>
                            <div className="w-full max-w-[28px] bg-slate-200 rounded-t-md relative flex flex-col justify-end overflow-hidden" style={{ height: `${totalHeight}%` }}>
                              <div
                                className={`w-full transition-all duration-500 ${isSelected ? 'bg-emerald-600' : 'bg-emerald-500 group-hover:bg-emerald-600'
                                  }`}
                                style={{ height: `${compHeight}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-12 gap-2 text-center text-[11px] font-semibold text-slate-600">
                      {monthlyStats.map((m) => (
                        <div
                          key={m.monthKey}
                          onClick={() => setSelectedMonthFilter(selectedMonthFilter === m.monthKey ? 'ALL' : m.monthKey)}
                          className={`cursor-pointer truncate ${selectedMonthFilter === m.monthKey ? 'text-emerald-700 font-bold underline' : ''}`}
                        >
                          {m.monthLabel}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-center gap-6 pt-2 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-emerald-500 inline-block" />
                        <span>Completed Projects</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded bg-slate-300 inline-block" />
                        <span>Total Projects</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No monthly trend data available yet.
                  </div>
                )}
              </div>

              {/* 3. FILTERABLE PROJECT LIST DATA TABLE */}
              <div>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-3">
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <Icon name="format_list_bulleted" size={18} className="text-emerald-600" />
                    Detailed Project List & Status ({modalFilteredProjects.length})
                  </h4>

                  {/* Filter Dropdowns */}
                  <div className="flex flex-wrap gap-2 text-xs">
                    {/* Filter by Type */}
                    <select
                      value={selectedTypeFilter}
                      onChange={(e) => setSelectedTypeFilter(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-medium text-slate-700 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="ALL">All Project Types</option>
                      {projectTypeStats.map((t) => (
                        <option key={t.projectType} value={t.projectType}>
                          {t.projectType}
                        </option>
                      ))}
                    </select>

                    {/* Filter by Status */}
                    <select
                      value={selectedStatusFilter}
                      onChange={(e) => setSelectedStatusFilter(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-medium text-slate-700 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="Completed">Completed</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Pending">Pending</option>
                      <option value="On Hold">On Hold</option>
                      <option value="Not Started">Not Started</option>
                    </select>

                    {/* Filter by Month */}
                    <select
                      value={selectedMonthFilter}
                      onChange={(e) => setSelectedMonthFilter(e.target.value)}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-medium text-slate-700 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="ALL">All Months</option>
                      {monthlyStats.map((m) => (
                        <option key={m.monthKey} value={m.monthKey}>
                          {m.monthLabel}
                        </option>
                      ))}
                    </select>

                    {/* Filter by Date Range Calendar */}
                    <div className="relative">
                      <DateRangePicker
                        startDateStr={startDateFilter}
                        endDateStr={endDateFilter}
                        onChange={(start, end) => {
                          setStartDateFilter(start || '');
                          setEndDateFilter(end || '');
                        }}
                        align="right"
                      />
                    </div>

                    {(selectedTypeFilter !== 'ALL' || selectedStatusFilter !== 'ALL' || selectedMonthFilter !== 'ALL' || startDateFilter || endDateFilter) && (
                      <button
                        onClick={() => {
                          setSelectedTypeFilter('ALL');
                          setSelectedStatusFilter('ALL');
                          setSelectedMonthFilter('ALL');
                          setStartDateFilter('');
                          setEndDateFilter('');
                        }}
                        className="px-2.5 py-1.5 text-xs text-rose-600 hover:text-rose-800 font-bold underline cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                </div>

                {/* Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-4 w-12 text-center">#</th>
                          <th className="py-2.5 px-4">Project Name</th>
                          <th className="py-2.5 px-4">Type</th>
                          <th className="py-2.5 px-4 text-center">Completion</th>
                          <th className="py-2.5 px-4 text-center">Modules</th>
                          <th className="py-2.5 px-4 text-center">Status</th>
                          <th className="py-2.5 px-4 text-center">End Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {loading ? (
                          <TableLoader
                            colSpan={7}
                            message="Loading project statistics..."
                            subMessage="Gathering overview data."
                            icon="dashboard"
                          />
                        ) : modalFilteredProjects.length > 0 ? (
                          modalFilteredProjects.map((p, idx) => {
                            const pId = p.id || p._id;
                            let statusBadgeClass = "bg-slate-100 text-slate-700 border-slate-300";
                            if (p.projectStatus === "Completed") statusBadgeClass = "bg-emerald-50 text-emerald-800 border-emerald-200";
                            else if (p.projectStatus === "In Progress") statusBadgeClass = "bg-blue-50 text-blue-800 border-blue-200";
                            else if (p.projectStatus === "Pending") statusBadgeClass = "bg-orange-50 text-orange-800 border-orange-200";
                            else if (p.projectStatus === "On Hold") statusBadgeClass = "bg-rose-50 text-rose-800 border-rose-200";

                            return (
                              <tr key={pId || idx} className="hover:bg-slate-50 transition-colors">
                                <td className="py-2.5 px-4 text-center text-slate-400 font-semibold">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-4 font-bold text-slate-800">
                                  <button
                                    onClick={() => {
                                      setIsStatsModalOpen(false);
                                      navigate(`/admin/projects/${pId}?tab=submodules`);
                                    }}
                                    className="hover:text-emerald-600 hover:underline cursor-pointer text-left inline-flex items-center gap-1.5 group"
                                    title="Click to view Sub-Modules"
                                  >
                                    <span>{p.projectName}</span>
                                    <Icon
                                      name="touch_app"
                                      size={14}
                                      className="text-slate-400 group-hover:text-emerald-600 group-hover:scale-110 transition-all flex-shrink-0"
                                    />
                                  </button>
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-600">
                                  <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                                    {p.projectType || 'Unassigned'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-center font-bold text-slate-700">
                                  {p.percentage}%
                                </td>
                                <td className="py-2.5 px-4 text-center font-medium text-slate-600">
                                  {p.completedModules}/{p.totalModules}
                                </td>
                                <td className="py-2.5 px-4 text-center">
                                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass}`}>
                                    {p.projectStatus || 'Not Started'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-center text-slate-500 font-medium">
                                  {p.endDate ? formatDateOnly(p.endDate) : '-'}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="7" className="py-8 text-center text-xs text-slate-400 italic">
                              No projects matching the selected statistics filters.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-between items-center flex-shrink-0">
              <span className="text-xs text-slate-500 font-medium">
                Showing {modalFilteredProjects.length} of {projectList.length} total projects
              </span>
              <button
                onClick={() => setIsStatsModalOpen(false)}
                className="px-5 py-2 bg-slate-800 text-white rounded-lg font-bold text-xs hover:bg-slate-900 transition-colors cursor-pointer"
              >
                Close Statistics
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
