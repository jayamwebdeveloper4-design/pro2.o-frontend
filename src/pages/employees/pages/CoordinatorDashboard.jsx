import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { useToast } from '../../../context/ToastContext';
import { getCoordinatorDashboard } from '../../../api/coordinatorTaskService';

// Check if user has Coordinator designation
export const checkIsCoordinator = (user) => {
  if (!user) return false;
  const dType = String(user.designationType || user.positionType || user.position || '').toLowerCase().trim();
  return (
    dType === 'co-ordinator' ||
    dType === 'coordinator' ||
    dType.includes('co-ordinator') ||
    dType.includes('coordinator') ||
    dType.includes('coord')
  );
};

const CoordinatorDashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const loggedInUser = useSelector((state) => state.auth?.user);

  const isCoordinator = useMemo(() => checkIsCoordinator(loggedInUser), [loggedInUser]);

  // Dashboard Stats
  const [completedTasks, setCompletedTasks] = useState(0);
  const [inProgressTasks, setInProgressTasks] = useState(0);
  const [pendingTasks, setPendingTasks] = useState(0);
  const [notStartedTasks, setNotStartedTasks] = useState(0);
  const [overallProgress, setOverallProgress] = useState(0.0);

  // Cards array and filters
  const [cards, setCards] = useState([]);
  const [selectedCard, setSelectedCard] = useState(null);
  const [filterType, setFilterType] = useState('Today'); // 'Today' | 'All'
  const [initialLoading, setInitialLoading] = useState(true);
  const [isFilterChanging, setIsFilterChanging] = useState(false);

  // Details View Modal (Read-Only)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  // Animated counters matching standard employee dashboard design
  const runCountersAnimation = (
    targetCompleted = 0,
    targetInProgress = 0,
    targetPending = 0,
    targetNotStarted = 0,
    targetProgress = 0.0
  ) => {
    setCompletedTasks(0);
    setInProgressTasks(0);
    setPendingTasks(0);
    setNotStartedTasks(0);
    setOverallProgress(0.0);

    const duration = 700; // ms
    const frameRate = 60;
    const totalFrames = Math.max(1, (duration / 1000) * frameRate);
    let currentFrame = 0;

    const timer = setInterval(() => {
      currentFrame++;
      const ratio = currentFrame / totalFrames;

      setCompletedTasks(Math.min(targetCompleted, Math.round(targetCompleted * ratio)));
      setInProgressTasks(Math.min(targetInProgress, Math.round(targetInProgress * ratio)));
      setPendingTasks(Math.min(targetPending, Math.round(targetPending * ratio)));
      setNotStartedTasks(Math.min(targetNotStarted, Math.round(targetNotStarted * ratio)));
      setOverallProgress(Math.min(targetProgress, parseFloat((targetProgress * ratio).toFixed(1))));

      if (currentFrame >= totalFrames) {
        clearInterval(timer);
        setCompletedTasks(targetCompleted);
        setInProgressTasks(targetInProgress);
        setPendingTasks(targetPending);
        setNotStartedTasks(targetNotStarted);
        setOverallProgress(targetProgress);
      }
    }, 1000 / frameRate);
  };

  // Fetch Dashboard Data from API
  const fetchDashboardData = async (activeFilter = filterType, isFirst = false) => {
    try {
      if (isFirst) {
        setInitialLoading(true);
      } else {
        setIsFilterChanging(true);
      }

      const params = { filterType: activeFilter };
      const res = await getCoordinatorDashboard(params);

      if (res && res.success) {
        const receivedCards = res.cards || [];
        setCards(receivedCards);
        runCountersAnimation(
          res.completedTasks || 0,
          res.inProgressTasks || 0,
          res.pendingTasks || 0,
          res.notStartedTasks || 0,
          res.overallProgress || 0.0
        );
      } else {
        toast.error(res?.message || 'Failed to fetch coordinator dashboard metrics');
      }
    } catch (err) {
      console.error('Coordinator Dashboard fetch error:', err);
      const msg = err?.response?.data?.message || 'Failed to load coordinator dashboard';
      toast.error(msg);
    } finally {
      setInitialLoading(false);
      setIsFilterChanging(false);
    }
  };

  useEffect(() => {
    if (isCoordinator) {
      fetchDashboardData(filterType, initialLoading);
    }
  }, [filterType, isCoordinator]);

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'In Progress':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'Pending':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'On Hold':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Not Started':
      default:
        return 'bg-surface-container-high text-on-surface-variant border-outline-variant/30';
    }
  };

  // Guard: If not a coordinator, inform and redirect
  if (!isCoordinator) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="w-16 h-16 rounded-full bg-error/10 text-error flex items-center justify-center mb-4">
          <Icon name="lock" size={32} />
        </div>
        <h3 className="text-title-lg font-bold text-on-surface mb-2">Access Restricted</h3>
        <p className="text-body-md text-on-surface-variant max-w-[480px] mb-6">
          This dashboard is exclusively available for employees with the <strong>Coordinator</strong> designation.
        </p>
        <button
          onClick={() => navigate('/employees/dashboard')}
          className="px-5 py-2.5 bg-primary text-white text-xs font-bold rounded-xl shadow-sm hover:brightness-110 transition-all cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  if (initialLoading) {
    return (
      <div className="flex justify-center items-center py-24">
        <div className="text-center">
          <div className="animate-spin inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full mb-4"></div>
          <p className="text-on-surface-variant font-medium">Loading coordinator dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`space-y-6 transition-opacity duration-200 ${
        isFilterChanging ? 'opacity-70 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Coordinator Dashboard</h2>
            <FrequentlyAccessedStar
              name="Coordinator Dashboard"
              path="/employees/dashboard"
              icon="dashboard_customize"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Overview of your assigned coordinator tasks, progress metrics, and time logs.
          </p>
        </div>

        {/* Tab/Filter Selector */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          <div className="flex items-center bg-surface-container-high p-1 rounded-xl border border-outline-variant/30 shadow-sm">
            <button
              onClick={() => setFilterType('Today')}
              disabled={isFilterChanging}
              className={`px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                filterType === 'Today'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Today's Tasks
            </button>
            <button
              onClick={() => setFilterType('All')}
              disabled={isFilterChanging}
              className={`px-4 py-2 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                filterType === 'All'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All Tasks
            </button>
          </div>
        </div>
      </div>

      {/* 4 Top Metric Cards (matching Employee Dashboard layout) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Completed Tasks */}
        <div className="bg-primary p-6 rounded-lg shadow-lg shadow-primary/10 relative overflow-hidden group cursor-default h-[110px] flex flex-col justify-between text-white">
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">Completed Tasks</span>
            <Icon name="check_circle" size={24} className="text-white" />
          </div>
          <div className="relative z-10">
            <span className="text-3xl font-bold transition-all duration-300">{completedTasks}</span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="check_circle" size={120} />
          </div>
        </div>

        {/* In-Progress Tasks */}
        <div className="bg-primary p-6 rounded-lg shadow-lg shadow-primary/10 relative overflow-hidden group cursor-default h-[110px] flex flex-col justify-between text-white">
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">In-Progress Tasks</span>
            <Icon name="hourglass_empty" size={24} className="text-white" />
          </div>
          <div className="relative z-10">
            <span className="text-3xl font-bold transition-all duration-300">{inProgressTasks}</span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="hourglass_empty" size={120} />
          </div>
        </div>

        {/* Pending Tasks */}
        <div className="bg-primary p-6 rounded-lg shadow-lg shadow-primary/10 relative overflow-hidden group cursor-default h-[110px] flex flex-col justify-between text-white">
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">Pending Tasks</span>
            <Icon name="pending" size={24} className="text-white" />
          </div>
          <div className="relative z-10">
            <span className="text-3xl font-bold transition-all duration-300">{pendingTasks}</span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="pending" size={120} />
          </div>
        </div>

        {/* Overall Progress */}
        <div className="bg-primary p-6 rounded-lg shadow-lg shadow-primary/10 relative overflow-hidden group cursor-default h-[110px] flex flex-col justify-between text-white">
          <div className="relative z-10 flex justify-between items-start">
            <span className="text-label-md font-bold text-white/80 uppercase tracking-wider">Overall Progress</span>
            <Icon name="trending_up" size={24} className="text-white" />
          </div>
          <div className="relative z-10">
            <span className="text-3xl font-bold transition-all duration-300">{overallProgress.toFixed(1)}%</span>
          </div>
          <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
            <Icon name="trending_up" size={120} />
          </div>
        </div>
      </div>

      {/* Task Summary Card Section */}
      <div className="flex items-center justify-between">
        <h3 className="text-title-md font-title-md text-on-surface">
          {filterType === 'Today' ? "Today's Work" : `All Tasks by Date (${cards.length})`}
        </h3>
      </div>

      {cards.length === 0 ? (
        <div className="w-full py-12 px-6 text-center text-sm text-on-surface-variant font-medium bg-white rounded-xl border border-outline-variant/20 shadow-sm flex flex-col items-center justify-center gap-2">
          <Icon name="event_busy" size={32} className="text-on-surface-variant/40 mb-1" />
          <p>
            {filterType === 'Today'
              ? "No coordinator tasks scheduled for today. Switch to 'All Tasks' to view your complete task backlog."
              : 'No coordinator tasks assigned to you.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((cardItem) => (
            <div
              key={cardItem._id}
              className="p-6 rounded-xl shadow-sm border border-outline-variant/30 bg-white hover:shadow-md transition-all duration-300 group flex flex-col items-center text-center relative"
            >
              {/* 1. Status Header */}
              <div className="w-full flex justify-between items-center mb-4 text-xs">
                {cardItem.hasRunningLog ? (
                  <span className="flex items-center gap-1 text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full animate-pulse border border-blue-200">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    <span>Running</span>
                  </span>
                ) : (
                  <span></span>
                )}

                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] border ${getStatusBadgeStyle(
                    cardItem.status
                  )}`}
                >
                  {cardItem.status}
                </span>
              </div>

              {/* 2. Center Icon Container */}
              <div className="w-20 h-20 mb-4 flex items-center justify-center bg-surface-bright rounded-2xl p-4 shadow-sm border border-outline-variant/20 relative">
                <Icon name="business_center" size={38} className="text-on-surface-variant/70" />
              </div>

              {/* 3. Title */}
              <h4
                onClick={() => {
                  setSelectedCard(cardItem);
                  setIsDetailsOpen(true);
                }}
                className="text-title-md font-bold text-on-surface mb-1 truncate w-full cursor-pointer hover:text-primary transition-colors"
                title={cardItem.title}
              >
                {cardItem.title}
              </h4>

              {/* 4. Date Line */}
              <p className="text-xs text-on-surface-variant font-medium mb-4 flex items-center gap-1 justify-center">
                <Icon name="event" size={16} className="text-primary" />
                <span>
                  Date : <strong>{cardItem.date}</strong>
                </span>
              </p>

              {/* 5. Circular Progress */}
              <div className="relative w-28 h-28 mb-6">
                <svg className="w-full h-full rotate-[-90deg]" viewBox="0 0 100 100">
                  <circle
                    className="text-surface-container stroke-current"
                    cx="50"
                    cy="50"
                    fill="transparent"
                    r="40"
                    strokeWidth="8"
                  ></circle>
                  <circle
                    className="text-primary stroke-current"
                    cx="50"
                    cy="50"
                    fill="transparent"
                    r="40"
                    strokeLinecap="round"
                    strokeWidth="8"
                    style={{
                      strokeDasharray: '251.2',
                      strokeDashoffset: `${251.2 - (251.2 * (cardItem.percentage || 0)) / 100}`,
                      transition: 'stroke-dashoffset 0.8s ease-in-out',
                    }}
                  ></circle>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-headline-md font-bold text-on-surface">
                    {cardItem.percentage || 0}%
                  </span>
                </div>
              </div>

              {/* 6. Sub-metrics Breakdown */}
              <div className="w-full py-3.5 my-4 border-y border-outline-variant/25 text-center">
                <p className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">
                  TASKS
                </p>
                <p className="text-xl font-bold text-on-surface">
                  {cardItem.metric1Value}
                </p>
              </div>

              {/* 7. Action Buttons */}
              <div className="flex gap-2 w-full pt-3 border-t border-outline-variant/20">
                <button
                  onClick={() => {
                    setSelectedCard(cardItem);
                    setIsDetailsOpen(true);
                  }}
                  className="flex-1 py-1.5 px-3 bg-primary/10 hover:bg-primary hover:text-white text-primary text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <Icon name="visibility" size={16} />
                  View Details
                </button>

                <button
                  onClick={() => navigate('/employees/coordinator-work')}
                  className="flex-1 py-1.5 px-3 border border-outline-variant/40 hover:bg-surface-container text-on-surface rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Icon name="task" size={16} />
                  My Work
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Card Details Modal (Read-Only) */}
      {isDetailsOpen && selectedCard && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
            onClick={() => {
              setIsDetailsOpen(false);
              setSelectedCard(null);
            }}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-[92vw] sm:w-[480px] md:w-[520px] max-w-[520px] max-h-[90vh] overflow-hidden relative z-10 border border-slate-100 flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border bg-primary/10 text-primary border-primary/20">
                  {filterType === 'Today' ? 'Daily Summary' : 'Task Details'}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusBadgeStyle(
                    selectedCard.status
                  )}`}
                >
                  {selectedCard.status}
                </span>
              </div>
              <button
                onClick={() => {
                  setIsDetailsOpen(false);
                  setSelectedCard(null);
                }}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-5 overflow-y-auto">
              <div>
                <h3 className="text-xl font-bold text-slate-800 mb-1">
                  {selectedCard.title}
                </h3>
                <p className="text-xs text-slate-500 font-medium flex items-center gap-1.5 mt-1">
                  <Icon name="event" size={16} className="text-primary" />
                  <span>
                    Date : <strong className="text-slate-700">{selectedCard.date}</strong>
                  </span>
                </p>
              </div>

              {selectedCard.description && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Description
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {selectedCard.description}
                  </p>
                </div>
              )}

              {/* Progress & Metrics */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-center">
                <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                  TASKS
                </span>
                <span className="text-3xl font-bold text-slate-800">
                  {selectedCard.metric1Value}
                </span>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Completion</span>
                <span className="text-sm font-bold text-primary">{selectedCard.percentage || 0}%</span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/80 flex justify-end gap-2.5">
              <button
                onClick={() => {
                  setIsDetailsOpen(false);
                  setSelectedCard(null);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl cursor-pointer transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setIsDetailsOpen(false);
                  navigate('/employees/coordinator-work');
                }}
                className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl hover:brightness-110 cursor-pointer shadow-sm transition-all flex items-center gap-1.5"
              >
                <Icon name="business_center" size={16} />
                Open in Coordinator Work
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoordinatorDashboard;
