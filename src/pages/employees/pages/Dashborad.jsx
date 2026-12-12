import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../../context/ToastContext';
import { getEmployeeDashboard, getEmployeeDashboardCompletedProjects } from '../../../api/projectService';
import { formatDateOnly } from '../../../utils/dateFormatter';
import CoordinatorDashboard, { checkIsCoordinator } from './CoordinatorDashboard';

function Dashboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const loggedInUser = useSelector((state) => state.auth?.user);
  const isCoordinator = checkIsCoordinator(loggedInUser);

  // If logged-in user is a Coordinator, render CoordinatorDashboard directly
  if (isCoordinator) {
    return <CoordinatorDashboard />;
  }

  const [completedProjects, setCompletedProjects] = useState(0);
  const [inProgressProjects, setInProgressProjects] = useState(0);
  const [pendingProjects, setPendingProjects] = useState(0);
  const [notStartedProjects, setNotStartedProjects] = useState(0);
  const [onHoldProjects, setOnHoldProjects] = useState(0);
  const [overallProgress, setOverallProgress] = useState(0.0);
  const [progressWidth, setProgressWidth] = useState('0%');

  const [rawProjects, setRawProjects] = useState([]);
  const [completedProjectsList, setCompletedProjectsList] = useState([]);
  const [isLoadingCompleted, setIsLoadingCompleted] = useState(false);
  const [activeStatusFilter, setActiveStatusFilter] = useState('ALL'); // 'ALL' | 'IN_PROGRESS' | 'PENDING' | 'NOT_STARTED' | 'ON_HOLD' | 'COMPLETED'
  const [filterType, setFilterType] = useState('My'); // 'My' | 'All'
  const [initialLoading, setInitialLoading] = useState(true);
  const [isFilterChanging, setIsFilterChanging] = useState(false);
  const projectsSectionRef = useRef(null);

  const runCountersAnimation = (
    targetCompleted = 0,
    targetInProgress = 0,
    targetPending = 0,
    targetNotStarted = 0,
    targetOnHold = 0,
    targetProgress = 0.0
  ) => {
    setCompletedProjects(0);
    setInProgressProjects(0);
    setPendingProjects(0);
    setNotStartedProjects(0);
    setOnHoldProjects(0);
    setOverallProgress(0.0);
    setProgressWidth('0%');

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
      setNotStartedProjects(Math.min(targetNotStarted, Math.round(targetNotStarted * ratio)));
      setOnHoldProjects(Math.min(targetOnHold, Math.round(targetOnHold * ratio)));
      setOverallProgress(Math.min(targetProgress, parseFloat((targetProgress * ratio).toFixed(1))));

      if (currentFrame >= totalFrames) {
        clearInterval(timer);
        setCompletedProjects(targetCompleted);
        setInProgressProjects(targetInProgress);
        setPendingProjects(targetPending);
        setNotStartedProjects(targetNotStarted);
        setOnHoldProjects(targetOnHold);
        setOverallProgress(targetProgress);
        setProgressWidth(`${targetProgress}%`);
      }
    }, 1000 / frameRate);

    setTimeout(() => {
      setProgressWidth(`${targetProgress}%`);
    }, 50);
  };

  const fetchDashboardData = async (filter = filterType, isFirstLoad = false) => {
    try {
      if (isFirstLoad) {
        setInitialLoading(true);
      } else {
        setIsFilterChanging(true);
      }
      const res = await getEmployeeDashboard(filter);
      if (res && res.success) {
        setRawProjects(res.projectList || []);
        runCountersAnimation(
          res.completedProjects || 0,
          res.inProgressProjects || 0,
          res.pendingProjects || 0,
          res.notStartedProjects || 0,
          res.onHoldProjects || 0,
          res.overallProgress || 0.0
        );
      } else {
        toast.error(res?.message || 'Failed to fetch dashboard metrics');
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load dashboard data');
    } finally {
      setInitialLoading(false);
      setIsFilterChanging(false);
    }
  };

  useEffect(() => {
    fetchDashboardData(filterType, initialLoading);
  }, [filterType]);

  const handleSelectStatusTab = async (tab) => {
    setActiveStatusFilter(tab);
    if (tab === 'COMPLETED' && completedProjectsList.length === 0) {
      try {
        setIsLoadingCompleted(true);
        const res = await getEmployeeDashboardCompletedProjects(filterType);
        if (res && res.success) {
          setCompletedProjectsList(res.completedProjects || []);
        } else {
          toast.error(res?.message || 'Failed to fetch completed projects');
        }
      } catch (err) {
        console.error('Error fetching completed projects:', err);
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

  const handleFilterChange = async (type) => {
    if (type === filterType) return;
    setFilterType(type);
    setCompletedProjectsList([]); // Clear cached completed projects for new filter type
    if (activeStatusFilter === 'COMPLETED') {
      try {
        setIsLoadingCompleted(true);
        const res = await getEmployeeDashboardCompletedProjects(type);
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

  // Filter active/non-completed projects for the dashboard grid
  const displayedActiveProjects = rawProjects.filter((project) => {
    const rawSt = (project.projectStatus || project.status || '').toString().trim().toLowerCase();
    const isProjectOnHold = rawSt === 'on hold' || rawSt === 'hold';

    if (activeStatusFilter === 'IN_PROGRESS') return (rawSt === 'in progress' || rawSt === 'in-progress') && !isProjectOnHold;
    if (activeStatusFilter === 'PENDING') return rawSt === 'pending' && !isProjectOnHold;
    if (activeStatusFilter === 'NOT_STARTED') return (rawSt === 'not started' || !rawSt) && !isProjectOnHold;
    if (activeStatusFilter === 'ON_HOLD') return isProjectOnHold;
    return true; // 'ALL' shows all active projects
  });

  // When 'COMPLETED' is selected, display completedProjectsList; otherwise displayedActiveProjects
  const displayedProjects = activeStatusFilter === 'COMPLETED'
    ? completedProjectsList
    : displayedActiveProjects;

  if (initialLoading) {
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
    <div className={`space-y-6 transition-opacity duration-200 ${isFilterChanging ? 'opacity-70 pointer-events-none' : 'opacity-100'}`}>
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Dashboard</h2>
            <FrequentlyAccessedStar
              name="Dashboard"
              path="/employees/dashboard"
              icon="dashboard_customize"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">Overview of metrics, statistics, and active projects.</p>
        </div>
        
        {/* Tab/Filter Selector */}
        <div className="flex items-center bg-surface-container-high p-1 rounded-xl border border-outline-variant/30 shadow-sm self-start sm:self-center">
          <button
            onClick={() => handleFilterChange('My')}
            disabled={isFilterChanging}
            className={`px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              filterType === 'My'
                ? 'bg-primary text-white shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            My Projects
          </button>
          <button
            onClick={() => handleFilterChange('All')}
            disabled={isFilterChanging}
            className={`px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
              filterType === 'All'
                ? 'bg-primary text-white shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            All Projects
          </button>
        </div>
      </div>

      {/* 4 Top Metric Cards (interactive like Admin Dashboard) */}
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

        {/* In-Progress Projects */}
        <div
          onClick={() => handleStatCardClick('IN_PROGRESS')}
          className={`p-6 rounded-lg shadow-lg relative overflow-hidden group cursor-pointer transition-all duration-300 h-[110px] flex flex-col justify-between text-white select-none hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99] ${
            activeStatusFilter === 'IN_PROGRESS'
              ? 'bg-blue-700 ring-4 ring-blue-300/60 shadow-blue-700/20'
              : 'bg-primary shadow-primary/10'
          }`}
          title="Click to view In-Progress Projects"
        >
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">In-Progress Projects</span>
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

      {/* Project Grid Section Header (matching Admin Dashboard layout & pills) */}
      <div ref={projectsSectionRef} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 scroll-mt-6">
        <div>
          <h3 className="text-title-md font-title-md text-on-surface">
            {activeStatusFilter === 'COMPLETED' ? 'Completed Projects' : 'Active Projects'}
          </h3>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {activeStatusFilter === 'COMPLETED'
              ? `Overview of completed projects (${isLoadingCompleted ? '...' : displayedProjects.length})`
              : `Overview of ongoing, pending, and not started projects (${displayedProjects.length})`}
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
            All Active ({rawProjects.length})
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
            onClick={() => handleSelectStatusTab('NOT_STARTED')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeStatusFilter === 'NOT_STARTED'
                ? 'bg-slate-700 text-white shadow-sm font-bold'
                : 'text-on-surface-variant hover:text-slate-800 hover:bg-surface-container-high'
            }`}
          >
            <span>Not Started</span>
            {notStartedProjects > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeStatusFilter === 'NOT_STARTED' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-800'}`}>
                {notStartedProjects}
              </span>
            )}
          </button>
          {onHoldProjects > 0 && (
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
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeStatusFilter === 'ON_HOLD' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-800'}`}>
                {onHoldProjects}
              </span>
            </button>
          )}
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
        {isLoadingCompleted && activeStatusFilter === 'COMPLETED' ? (
          <div className="col-span-full py-16 flex flex-col items-center justify-center bg-white rounded-xl border border-outline-variant/20 shadow-sm">
            <div className="animate-spin inline-block w-8 h-8 border-4 border-emerald-500/20 border-t-emerald-600 rounded-full mb-3"></div>
            <p className="text-sm font-semibold text-on-surface-variant">Loading completed projects...</p>
          </div>
        ) : displayedProjects.length > 0 ? (
          displayedProjects.map((project, index) => {
            const strokeDashoffset = 251.2 - (251.2 * (project.percentage || 0)) / 100;
            const pId = project.projectRawId || project.id || project._id;
            const rawStatusStr = (project.projectStatus || project.status || "").toString().trim().toLowerCase();
            const isProjectOnHold = rawStatusStr === "on hold" || rawStatusStr === "hold";
            const isDirectOrFullCompleted = project.percentage === 100 || project.isDirectCompleted || rawStatusStr === 'completed';

            let displayedStatus = project.projectStatus || project.status || "Not Started";
            if (isProjectOnHold) {
              displayedStatus = "On Hold";
            } else if (isDirectOrFullCompleted && ((project.totalSubModules || 0) > 0 || (project.totalModules || 0) > 0 || project.isDirectCompleted)) {
              displayedStatus = "Completed";
            } else if (rawStatusStr === "pending") {
              displayedStatus = "Pending";
            } else if (rawStatusStr === "in progress" || rawStatusStr === "in-progress") {
              displayedStatus = "In Progress";
            } else if (rawStatusStr === "not started") {
              displayedStatus = "Not Started";
            }

            let badgeStyle = "bg-surface-container-high text-on-surface-variant";
            if (isProjectOnHold) {
              badgeStyle = "bg-amber-100 text-amber-800 border border-amber-300 font-extrabold tracking-wider";
            } else if (displayedStatus === "Completed") {
              badgeStyle = "bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold tracking-wider";
            } else if (displayedStatus === "In Progress") {
              badgeStyle = "bg-blue-100 text-blue-800 border border-blue-300 font-extrabold tracking-wider";
            } else if (displayedStatus === "Pending") {
              badgeStyle = "bg-orange-100 text-orange-800 border border-orange-300 font-extrabold tracking-wider";
            } else {
              badgeStyle = "bg-slate-100 text-slate-700 border border-slate-300 font-semibold tracking-wider";
            }

            return (
              <div
                key={pId || index}
                className={`p-6 rounded-xl shadow-sm border transition-all duration-300 group flex flex-col items-center text-center relative ${
                  isProjectOnHold
                    ? "bg-amber-50/40 border-amber-300/80 shadow-amber-100/30"
                    : displayedStatus === "Completed"
                    ? "bg-white border-emerald-200/80 hover:shadow-md"
                    : displayedStatus === "Pending"
                    ? "bg-white border-orange-200/80 hover:shadow-md"
                    : displayedStatus === "In Progress"
                    ? "bg-white border-blue-200/80 hover:shadow-md"
                    : "bg-white border-outline-variant/30 hover:shadow-md"
                }`}
              >
                {/* Status Header */}
                <div className="w-full flex justify-end items-center mb-4 text-xs">
                  {displayedStatus && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] ${badgeStyle}`}
                    >
                      {displayedStatus}
                    </span>
                  )}
                </div>

                {/* Project Image */}
                <div className="w-20 h-20 mb-4 flex items-center justify-center bg-surface-bright rounded-xl p-3 shadow-inner relative">
                  {project.projectImage ? (
                    <img 
                      alt={`${project.projectName} logo`} 
                      className="max-w-full max-h-full object-contain" 
                      src={
                        project.projectImage.startsWith("data:") || project.projectImage.startsWith("http")
                          ? project.projectImage
                          : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${project.projectImage}`
                      }
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=150&auto=format&fit=crop&q=60";
                      }}
                    />
                  ) : (
                    <Icon name="business_center" size={40} className="text-on-surface-variant/40" />
                  )}
                </div>

                {/* Project Title */}
                <h4
                  onClick={() => pId && navigate(`/employees/my-project/${pId}`)}
                  className="text-title-md font-bold text-on-surface mb-1 truncate w-full cursor-pointer hover:text-primary transition-colors"
                  title={project.projectName}
                >
                  {project.projectName}
                </h4>

                {/* Date */}
                <p className="text-xs text-on-surface-variant font-medium mb-4 flex items-center gap-1 justify-center">
                  <Icon name="event" size={16} className="text-primary" />
                  <span>End Date: <strong>{project.endDate ? formatDateOnly(project.endDate) : 'N/A'}</strong></span>
                </p>

                {/* Circular Progress */}
                <div className="relative w-28 h-28 mb-6">
                  <svg className="w-full h-full rotate-[-90deg]" viewBox="0 0 100 100">
                    <circle className="text-surface-container stroke-current" cx="50" cy="50" fill="transparent" r="40" strokeWidth="8"></circle>
                    <circle 
                      className={`${displayedStatus === "Completed" ? "text-emerald-600" : "text-primary"} stroke-current`} 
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
                    <span className="text-headline-md font-bold text-on-surface">{project.percentage}%</span>
                  </div>
                </div>

                {/* Modules & Sub-modules Breakdown */}
                <div className="grid grid-cols-2 w-full py-3.5 my-4 border-y border-outline-variant/25 text-center">
                  <div>
                    <p className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">MODULES</p>
                    <p className="text-lg font-bold text-on-surface">{project.completedModules || 0}/{project.totalModules || 0}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">SUB-MODULES</p>
                    <p className="text-lg font-bold text-on-surface">{project.completedSubModules || 0}/{project.totalSubModules || 0}</p>
                  </div>
                </div>

                {isProjectOnHold && (
                  <div className="w-full mb-3 bg-amber-100/90 text-amber-800 text-[11px] font-bold py-1 px-2.5 rounded-lg border border-amber-300/70 flex items-center justify-center gap-1.5 shadow-sm">
                    <Icon name="pause_circle" size={15} className="text-amber-700" />
                    <span>Project is On Hold</span>
                  </div>
                )}
                
                {/* View / Edit Work Actions */}
                <div className="flex gap-2 w-full pt-3 border-t border-outline-variant/20">
                  <button
                    onClick={() => pId && navigate(`/employees/my-project/${pId}`)}
                    className="flex-1 py-1.5 px-3 bg-primary/10 hover:bg-primary hover:text-white text-primary text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Icon name="visibility" size={16} />
                    View Details
                  </button>
                  {(() => {
                    const statusStr = (project.projectStatus || project.status || displayedStatus || "").toString().trim().toLowerCase();
                    const isOnHold = statusStr === "on hold" || statusStr === "hold";
                    return (
                      <button
                        disabled={isOnHold}
                        onClick={() => !isOnHold && pId && navigate(`/employees/my-project/${pId}/my-work`)}
                        className={`flex-1 py-1.5 px-3 border rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1 ${
                          isOnHold
                            ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-70"
                            : "border-outline-variant/40 hover:bg-surface-container text-on-surface cursor-pointer"
                        }`}
                        title={isOnHold ? "Project is On Hold" : "Go to My Work"}
                      >
                        <Icon name="task" size={16} />
                        My Work
                      </button>
                    );
                  })()}
                </div>
              </div>
            );
          })
        ) : (
          <div className="col-span-full py-12 text-center text-sm text-on-surface-variant font-medium bg-white rounded-lg border border-outline-variant/20 shadow-sm">
            {activeStatusFilter === 'COMPLETED'
              ? 'No completed projects found.'
              : activeStatusFilter === 'IN_PROGRESS'
              ? 'No in-progress projects found.'
              : activeStatusFilter === 'PENDING'
              ? 'No pending projects found.'
              : activeStatusFilter === 'NOT_STARTED'
              ? 'No not-started projects found.'
              : activeStatusFilter === 'ON_HOLD'
              ? 'No on-hold projects found.'
              : 'No active projects assigned to you.'}
          </div>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
