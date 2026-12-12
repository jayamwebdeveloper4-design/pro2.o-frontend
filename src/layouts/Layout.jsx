// src/layouts/Layout.jsx
import Icon from '../components/Icon';
import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useNavigate, NavLink, useLocation } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { useSelector, useDispatch } from 'react-redux';
import { clearUser } from '../store/slices/authSlice';
import { logoutAdmin, getAdminBadgeCounts } from '../api/adminService';
import { logoutEmployee, createTimeSheet, getTimeSheets } from '../api/employeeService';
import PushNotificationButton from '../components/PushNotificationButton';
import PendingTasksPopover from '../components/PendingTasksPopover';
import TimeIntimationPopover from '../components/TimeIntimationPopover';
import OfflineScreen from '../components/OfflineScreen';
import { useNetworkSync } from '../hooks/useNetworkSync';
import { saveOfflineAttendance, saveOfflineTimesheet, getPendingTimesheets } from '../utils/offlineDb';
import { unsubscribeUserFromPush } from '../utils/pushNotification';
import { useFrequentlyAccessed } from '../context/FrequentlyAccessedContext';
import { useConfirmation } from '../context/ConfirmationContext';
import chatWebSocketService from '../api/chatWebSocketService';

function Layout({ config }) {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const confirm = useConfirmation();
  const dispatch = useDispatch();
  const { isOnline } = useNetworkSync();
  const { frequentlyAccessedList, removeFrequentlyAccessed } = useFrequentlyAccessed();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isLunchCompletedToday, setIsLunchCompletedToday] = useState(false);
  const [isLunchTimeAllowed, setIsLunchTimeAllowed] = useState(false);
  const [isLunchLoggingOut, setIsLunchLoggingOut] = useState(false);
  const isLunchLoggingOutRef = useRef(false);

  // Real-time lunch time check (allowed strictly between 12:45 PM and 2:30 PM)
  useEffect(() => {
    const checkLunchTime = () => {
      const now = new Date();
      const minutes = now.getHours() * 60 + now.getMinutes();
      // 12:45 PM = 765 minutes, 2:30 PM = 870 minutes (14 * 60 + 30)
      setIsLunchTimeAllowed(minutes >= (12 * 60 + 45) && minutes < (14 * 60 + 30));
    };

    checkLunchTime();
    const interval = setInterval(checkLunchTime, 30000); // Re-check every 30 seconds
    return () => clearInterval(interval);
  }, []);
  const [unreadSubmissionsCount, setUnreadSubmissionsCount] = useState(0);
  const [pendingIpCount, setPendingIpCount] = useState(0);
  const [pendingNoticeCount, setPendingNoticeCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const sidebarRef = useRef(null);
  const profileRef = useRef(null);

  // Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchRef = useRef(null);

  const user = useSelector((state) => state.auth.user);

  const BASE_URL = import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000';

  const fetchUnreadCounts = async () => {
    try {
      const res = await getAdminBadgeCounts();
      if (res?.success) {
        setUnreadMessagesCount(res.unreadMessagesCount ?? res.unreadRequestsCount ?? 0);
        if (user?.role === 'admin' || user?.role === 'subadmin') {
          setUnreadSubmissionsCount(res.unreadSubmissionsCount || 0);
          setPendingIpCount(res.pendingIpCount || 0);
          setPendingNoticeCount(res.pendingNoticeCount || 0);
        }
      }
    } catch (err) {
      console.error('Failed to fetch unread counts:', err);
    }
  };

  // Fetch unread task submissions, IP requests, new notice requests, and message count
  useEffect(() => {
    if (!user) return;

    fetchUnreadCounts();

    const handleRefreshBadgeCounts = () => {
      fetchUnreadCounts();
    };
    window.addEventListener('refreshBadgeCounts', handleRefreshBadgeCounts);
    window.addEventListener('refreshMessageCount', handleRefreshBadgeCounts);
    return () => {
      window.removeEventListener('refreshBadgeCounts', handleRefreshBadgeCounts);
      window.removeEventListener('refreshMessageCount', handleRefreshBadgeCounts);
    };
  }, [user?._id || user?.id, user?.role, location.pathname]);

  // Connect WebSocket globally so all active users & tabs receive real-time updates
  useEffect(() => {
    if (user) {
      chatWebSocketService.connect({
        id: user._id || user.id,
        name: user.name || (user.role === 'admin' ? 'Admin' : 'User'),
        role: user.role || (config?.brand === 'EMPLOYEE' ? 'Employee' : 'Admin')
      });
    }
  }, [user, config?.brand]);

  // Real-time WebSocket subscription for live unread message badge updates without performance overhead
  useEffect(() => {
    if (!user) return;

    let debounceTimer = null;
    const triggerDebouncedFetch = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchUnreadCounts();
      }, 300);
    };

    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (
        event.type === 'new_message' ||
        event.type === 'messages_seen' ||
        event.type === 'thread_update' ||
        event.type === 'messages_deleted' ||
        event.type === 'allowed_ips_changed'
      ) {
        triggerDebouncedFetch();
      }
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [user?._id || user?.id, user?.role]);

  // Click outside search dropdown listener
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Scroll active sidebar link into view on path change (including refresh)
  useEffect(() => {
    if (sidebarRef.current) {
      const activeLink = sidebarRef.current.querySelector('.active-link');
      if (activeLink) {
        activeLink.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      }
    }
  }, [location.pathname]);

  // Dynamic Tab Title
  useEffect(() => {
    const path = location.pathname;
    let title = 'Project Management';

    const parts = path.split('/').filter(Boolean);
    if (parts.length > 0) {
      const lastPart = parts[parts.length - 1];

      const titleMap = {
        'dashboard': 'Dashboard',
        'employees': 'Employees',
        'attendance': 'Attendance',
        'employee-request': 'Employee Requests',
        'notice-requests': 'Notice Requests',
        'resignation': 'Resignation',
        'notice-period': 'Notice Period',
        'roles': 'Roles',
        'projects': 'Projects',
        'project-type': 'Project Types',
        'module': 'Modules',
        'task-templates': 'Task Templates',
        'tech-stack': 'Tech Stacks',
        'completed-tasks': 'Completed Tasks',
        'applications': 'Applications',
        'applicationform': 'Application Form',
        'blogs': 'Blogs',
        'categories': 'Categories',
        'taskform': 'Task Form',
        'taskmanagement': 'Task Management',
        'template': 'Templates',
        'profile': 'Profile',
        'settings': 'Settings',
        'employee-requests': 'Message',
        'manager-requests': 'Message',
        'login': 'Login'
      };

      if (titleMap[lastPart]) {
        title = titleMap[lastPart];
      } else {
        title = lastPart.charAt(0).toUpperCase() + lastPart.slice(1).replace(/[-_]/g, ' ');
      }
    }

    document.title = `${title} | Jayam Web Solutions`;
  }, [location.pathname]);

  const isAdmin = location.pathname.startsWith('/admin');

  const {
    brand,
    subBrand,
    brandIcon,
    roleLabel,
    userName,
    logoutPath,
    dashboardPath,
    dashboardLabel,
    dashboardIcon,
    searchPlaceholder,
    navSections,
    footerLinks,
  } = config;

  const pathPermissionKeyMap = {
    '/admin/employees': 'employees',
    '/admin/attendance': 'attendance',
    '/admin/leave-requests': 'leaveRequests',
    '/admin/employee-requests': 'employeeRequests',
    '/admin/designations': 'roles',
    '/admin/clients': 'clients',
    '/admin/updated-link': 'updatedLink',
    '/admin/projects': 'projects',
    '/admin/completed-projects': 'projects',
    '/admin/project-types': 'projectTypes',
    '/admin/prepare-modules': 'module',
    '/admin/prepare-task': 'taskTemplates',
    '/admin/technologies': 'techStack',
    '/admin/todo': 'todo',
    '/admin/task-todo': 'todo',
    '/admin/holiday-list': 'holidayList',
    '/admin/allowed-ips': 'allowedIps',
  };

  const isCoordinator = React.useMemo(() => {
    if (!user) return false;
    const dType = String(user.designationType || user.positionType || user.position || '').toLowerCase().trim();
    return dType === 'co-ordinator' || dType === 'coordinator' || dType.includes('co-ordinator') || dType.includes('coordinator') || dType.includes('coord');
  }, [user]);

  const effectiveDashboardLabel = React.useMemo(() => {
    if (isCoordinator && user?.role === 'employee') {
      return 'Coordinator Dashboard';
    }
    return dashboardLabel;
  }, [isCoordinator, user?.role, dashboardLabel]);

  const filteredNavSections = React.useMemo(() => {
    if (!navSections) return [];
    if (!user) return navSections;

    const hasCoordinatorAccess = (() => {
      if (isCoordinator) return true;
      if (Array.isArray(user.editAccess)) {
        return user.editAccess.some((a) => {
          if (!a || !a.name) return false;
          const norm = a.name.trim().toLowerCase().replace(/[-_\s]/g, '');
          return (norm === 'coordinatortask' || norm === 'timesheetmanual') && (a.canAdd || a.canEdit);
        });
      }
      return false;
    })();

    return navSections.map(section => {
      const filteredItems = section.items.filter(item => {
        if (user.role === 'subadmin') {
          if (item.path === '/admin/profile' || item.path === '/admin/subadmins') {
            return false;
          }
          return true;
        }

        // For Co-Ordinator (by designation): hide 'My Projects', show 'Coordinator Work'
        // For Co-Ordinator (by designation): hide 'My Projects' and 'Other Tasks', show 'Coordinator Work'
        if (isCoordinator && (item.path === '/employees/my-project' || item.path === '/employees/other-tasks' || item.path === '/employees/other-work')) {
          return false;
        }
        // For non-coordinators without coordinator access: hide 'Coordinator Work'
        if (!isCoordinator && !hasCoordinatorAccess && item.path === '/employees/coordinator-work') {
          return false;
        }

        return true;
      });
      return {
        ...section,
        items: filteredItems
      };
    }).filter(section => section.items.length > 0);
  }, [navSections, user]);

  const filteredFrequentlyAccessedList = React.useMemo(() => {
    if (!frequentlyAccessedList || !Array.isArray(frequentlyAccessedList)) return [];
    if (!user || user.role !== 'subadmin') return frequentlyAccessedList;

    return frequentlyAccessedList.filter((item) => {
      if (item.path === '/admin/profile' || item.path === '/admin/subadmins') {
        return false;
      }
      return true;
    });
  }, [frequentlyAccessedList, user]);

  const searchablePages = React.useMemo(() => {
    const pages = [];
    if (effectiveDashboardLabel && dashboardPath) {
      pages.push({
        name: effectiveDashboardLabel,
        path: dashboardPath,
        icon: dashboardIcon || 'dashboard_customize',
        sectionTitle: 'Main',
      });
    }

    (filteredNavSections || []).forEach((section) => {
      (section.items || []).forEach((item) => {
        pages.push({
          name: item.name,
          path: item.path,
          icon: item.icon || 'link',
          sectionTitle: section.title,
        });
      });
    });

    return pages;
  }, [filteredNavSections, effectiveDashboardLabel, dashboardPath, dashboardIcon]);

  const displayUserName = user ? user.name : userName;
  const displayRoleLabel = user
    ? (user.role.charAt(0).toUpperCase() + user.role.slice(1))
    : roleLabel;
  const displayUserPhoto = user ? user.photo : '';

  const getInitials = (name) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const handleLogout = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setIsSidebarOpen(false);
    setIsProfileDropdownOpen(false);
    setIsLogoutConfirmOpen(true);
  };

  const isAfter1245PM = () => {
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    return minutes >= (12 * 60 + 45); // 12:45 PM is 765 minutes
  };

  const handleLunchBreakLogout = async () => {
    const empId = user?._id || user?.id || user?.employeeId || localStorage.getItem('lastEmployeeId');

    // Throttling: prevent rapid multiple clicks (only 1 call to backend) and enforce 1-minute cooldown
    if (isLunchLoggingOutRef.current) return;

    const now = Date.now();
    const lastClickKey = `last_lunch_click_${empId || 'default'}`;
    const lastClick = parseInt(localStorage.getItem(lastClickKey) || '0', 10);
    const diffSecs = Math.floor((now - lastClick) / 1000);

    if (diffSecs < 60) {
      const remaining = 60 - diffSecs;
      toast.warning(`Please wait ${remaining} second${remaining > 1 ? 's' : ''} before initiating lunch break again.`);
      setIsLogoutConfirmOpen(false);
      return;
    }

    isLunchLoggingOutRef.current = true;
    setIsLunchLoggingOut(true);
    localStorage.setItem(lastClickKey, now.toString());
    setIsLogoutConfirmOpen(false);

    try {
      sessionStorage.setItem('intentional_logout', 'true');
      const isEmployee = user?.role === 'employee' || config?.brand === 'EMPLOYEE';
      const targetRedirect = isEmployee && empId ? `/employee/${empId}` : '/admin/login';

      const todayDate = new Date().toLocaleDateString('en-CA');
      const startTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

      let timesheetId = null;

      if (navigator.onLine && isEmployee) {
        try {
          const res = await createTimeSheet({
            date: todayDate,
            projectId: null,
            moduleId: null,
            subModuleId: null,
            taskDetails: 'Lunch Break',
            startingTime: startTimeStr,
            endingTime: null,
            status: 'Pending',
          });
          if (res?.timeSheet?.id || res?.timeSheet?._id) {
            timesheetId = res.timeSheet.id || res.timeSheet._id;
          }
        } catch (err) {
          console.error("Failed to create online lunch break timesheet:", err);
        }
      } else if (isEmployee && empId) {
        try {
          const offlineRecord = await saveOfflineTimesheet({
            employeeId: empId,
            date: todayDate,
            taskDetails: 'Lunch Break',
            startingTime: startTimeStr,
            endingTime: null,
            status: 'Pending'
          });
          timesheetId = offlineRecord.offlineId;
        } catch (err) {
          console.error("Failed to save offline lunch break timesheet:", err);
        }
      }

      if (isEmployee && empId) {
        localStorage.setItem(`activeLunchBreak_${empId}`, JSON.stringify({
          timesheetId,
          date: todayDate,
          startTime: startTimeStr,
          employeeId: empId
        }));
      }

      if (navigator.onLine) {
        try {
          await unsubscribeUserFromPush();
          if (isEmployee) {
            await logoutEmployee({ isLunchBreak: true, employeeId: empId });
          } else {
            await logoutAdmin();
          }
        } catch (error) {
          console.error("Logout error:", error);
        }
      }

      dispatch(clearUser());
      toast.success('Lunch Break started. Logged out successfully.');
      navigate(targetRedirect, { replace: true });
    } catch (err) {
      console.error("Lunch break logout error:", err);
      toast.error('An error occurred during lunch break logout.');
    } finally {
      isLunchLoggingOutRef.current = false;
      setIsLunchLoggingOut(false);
    }
  };

  const confirmLogout = async () => {
    sessionStorage.setItem('intentional_logout', 'true');
    setIsLogoutConfirmOpen(false);

    const empId = user?._id || user?.id || user?.employeeId || localStorage.getItem('lastEmployeeId');
    const isEmployee = user?.role === 'employee' || config?.brand === 'EMPLOYEE';

    let targetRedirect = '/admin/login';
    if (isEmployee && empId) {
      targetRedirect = `/employee/${empId}`;
    }

    if (!navigator.onLine && isEmployee && empId) {
      try {
        await saveOfflineAttendance({
          employeeId: empId,
          type: 'logout',
          date: new Date().toLocaleDateString('en-CA'),
          time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
        });
      } catch (err) {
        console.error("Failed to record offline logout:", err);
      }
    } else {
      try {
        await unsubscribeUserFromPush();
        if (isEmployee) {
          await logoutEmployee({ employeeId: empId });
          console.log("Employee logged out successfully");
        } else {
          await logoutAdmin();
          console.log("Admin logged out successfully");
        }
      } catch (error) {
        console.error("Logout error:", error);
      }
    }

    localStorage.removeItem("pm_employee_token");
    localStorage.removeItem("pm_admin_token");
    sessionStorage.removeItem("todo_login_popup_shown");
    dispatch(clearUser());
    toast.success('Logged out successfully');
    navigate(targetRedirect, { replace: true });
  };

  const isSameDayStr = (d1Str, d2Str) => {
    if (!d1Str || !d2Str) return false;
    const clean1 = String(d1Str).trim().split('T')[0];
    const clean2 = String(d2Str).trim().split('T')[0];
    if (clean1 === clean2) return true;

    const normalize = (str) => {
      if (str.includes('-')) {
        const parts = str.split('-');
        if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
      return str;
    };
    return normalize(clean1) === normalize(clean2);
  };

  useEffect(() => {
    if (!user) return;
    const empId = user?._id || user?.id || user?.employeeId || localStorage.getItem('lastEmployeeId');
    const isEmployee = user?.role === 'employee' || config?.brand === 'EMPLOYEE';
    if (!isEmployee || !empId) return;

    const todayDate = new Date().toLocaleDateString('en-CA');

    const checkLunchStatus = async () => {
      try {
        let isDone = false;

        const isLunchEntry = (ts) => {
          if (!ts) return false;
          const d = String(ts.taskDetails || ts.task || '').trim().toLowerCase();
          return d === 'lunch break' || d === 'lunch';
        };

        // Check active lunch break in localStorage (valid for today only)
        const activeLunchStr = localStorage.getItem(`activeLunchBreak_${empId}`);
        if (activeLunchStr) {
          try {
            const parsed = JSON.parse(activeLunchStr);
            if (parsed && isSameDayStr(parsed.date, todayDate)) {
              isDone = true;
            } else {
              localStorage.removeItem(`activeLunchBreak_${empId}`);
            }
          } catch {
            localStorage.removeItem(`activeLunchBreak_${empId}`);
          }
        }

        if (navigator.onLine) {
          const res = await getTimeSheets(todayDate);
          if (res?.timeSheets && Array.isArray(res.timeSheets)) {
            const hasLunchLog = res.timeSheets.some(
              (ts) => isSameDayStr(ts.date, todayDate) && isLunchEntry(ts)
            );
            if (hasLunchLog) isDone = true;
          }
          localStorage.setItem(`lunch_completed_${empId}_${todayDate}`, String(isDone));
        } else {
          const localFlag = localStorage.getItem(`lunch_completed_${empId}_${todayDate}`);
          if (localFlag === 'true') {
            isDone = true;
          } else {
            const pending = await getPendingTimesheets();
            if (pending && Array.isArray(pending)) {
              const hasLunchLog = pending.some(
                (ts) => String(ts.employeeId) === String(empId) &&
                  isSameDayStr(ts.date, todayDate) &&
                  isLunchEntry(ts)
              );
              if (hasLunchLog) isDone = true;
            }
          }
        }

        setIsLunchCompletedToday(isDone);
      } catch (err) {
        console.error("Error checking lunch break status:", err);
      }
    };

    checkLunchStatus();
  }, [user, config?.brand]);

  const handleLinkClick = () => {
    setIsSidebarOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setIsProfileDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleProfileClick = () => {
    if (isAdmin) {
      navigate('/admin/profile');
    } else {
      navigate('/employees/profile');
    }

    setIsProfileDropdownOpen(false);
  };

  return (
    <div className="bg-background text-on-background h-screen overflow-hidden">

      {/* Mobile Backdrop Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        ref={sidebarRef}
        className={`fixed left-0 top-0 h-full w-[220px] bg-surface border-r border-outline-variant/30 shadow-sm flex flex-col py-6 z-50 overflow-y-auto custom-scrollbar transition-transform duration-300 lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        {/* Brand */}
        <div className="px-6 mb-8">
          <div className="flex flex-col items-center text-center gap-1 mb-2">
            <div>
              <h1 className="text-title-md font-bold text-on-surface">{brand}</h1>
              <p className="text-[10px] font-bold text-primary leading-none uppercase tracking-widest mt-1">
                {subBrand}
              </p>
            </div>
          </div>

          {/* Dashboard / Home button */}
          <button
            onClick={() => { navigate(dashboardPath); handleLinkClick(); }}
            className="w-full mt-4 bg-primary text-white py-3 px-4 rounded-lg flex items-center justify-center gap-2 font-bold text-label-md transition-all active:scale-[0.98] shadow-md shadow-primary/20 cursor-pointer"
          >
            <Icon name={dashboardIcon} size={20} />
            {effectiveDashboardLabel}
          </button>
        </div>

        {/* Nav sections */}
        <nav className="flex-1 space-y-1">
          {/* Frequently Accessed section */}
          {filteredFrequentlyAccessedList && filteredFrequentlyAccessedList.length > 0 && (
            <div>
              <div className="px-6 py-2 mt-2 first:mt-0">
                <span className="text-label-md font-label-md text-on-surface-variant/60 uppercase tracking-widest">
                  Frequently Accessed
                </span>
              </div>

              {filteredFrequentlyAccessedList.map((item) => {
                const isNavLink = item.path && item.path.startsWith('/');
                const baseClass =
                  'flex items-center gap-3 py-3 px-6 transition-all duration-200 group relative';

                let resolvedBadge;
                if (user) {
                  if (item.path === '/admin/leave-requests') {
                    resolvedBadge = user.pendingLeaveRequests;
                  } else if (item.path === '/admin/notice-requests') {
                    resolvedBadge = typeof pendingNoticeCount === 'number' ? pendingNoticeCount : (user?.pendingNoticeCount || 0);
                  } else if (item.path === '/admin/updated-link' || item.path === '/employees/updated-link') {
                    resolvedBadge = unreadSubmissionsCount;
                  } else if (item.path === '/admin/allowed-ips') {
                    resolvedBadge = pendingIpCount;
                  } else if (item.path === '/admin/employee-requests' || item.path === '/employees/manager-requests') {
                    resolvedBadge = unreadMessagesCount;
                  }
                }

                if (isNavLink) {
                  return (
                    <NavLink
                      key={`freq-${item.path}`}
                      to={item.path}
                      onClick={handleLinkClick}
                      className={({ isActive }) =>
                        `${baseClass} ${isActive
                          ? 'active-link bg-primary/10 text-primary font-bold border-l-4 border-primary rounded-r-lg'
                          : 'text-on-surface-variant hover:bg-surface-container'
                        }`
                      }
                    >
                      <Icon name={item.icon || 'star'} size={18} />
                      <span className="text-label-md font-label-md flex-1 truncate">{item.name}</span>
                      {resolvedBadge !== undefined && resolvedBadge > 0 && (
                        <span className={`${
                          item.path === '/admin/employee-requests' || item.path === '/employees/manager-requests'
                            ? 'bg-red-600 text-white font-extrabold shadow-xs shadow-red-500/50'
                            : 'bg-error text-on-error font-bold'
                        } text-[10px] px-1.5 py-0.5 rounded-full min-w-5 h-5 flex items-center justify-center animate-pulse`}>
                          {resolvedBadge}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          removeFrequentlyAccessed(item.path);
                        }}
                        className="opacity-0 group-hover:opacity-100 hover:text-error text-on-surface-variant/50 p-1 rounded transition-opacity cursor-pointer flex items-center justify-center"
                        title={`Remove "${item.name}" from Frequently Accessed`}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </NavLink>
                  );
                }

                return (
                  <a
                    key={`freq-${item.path}`}
                    href={item.path}
                    onClick={handleLinkClick}
                    className={`${baseClass} text-on-surface-variant hover:bg-surface-container`}
                  >
                    <Icon name={item.icon || 'star'} size={18} />
                    <span className="text-label-md font-label-md flex-1 truncate">{item.name}</span>
                    {resolvedBadge !== undefined && resolvedBadge > 0 && (
                      <span className={`${
                        item.path === '/admin/employee-requests' || item.path === '/employees/manager-requests'
                          ? 'bg-red-600 text-white font-extrabold shadow-xs shadow-red-500/50'
                          : 'bg-error text-on-error font-bold'
                      } text-[10px] px-1.5 py-0.5 rounded-full min-w-5 h-5 flex items-center justify-center animate-pulse`}>
                        {resolvedBadge}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        removeFrequentlyAccessed(item.path);
                      }}
                      className="opacity-0 group-hover:opacity-100 hover:text-error text-on-surface-variant/50 p-1 rounded transition-opacity cursor-pointer flex items-center justify-center"
                      title={`Remove "${item.name}" from Frequently Accessed`}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </a>
                );
              })}
            </div>
          )}

          {filteredNavSections.map((section) => (
            <React.Fragment key={section.id}>
              <div className="px-6 py-2 mt-2 first:mt-0">
                <span className="text-label-md font-label-md text-on-surface-variant/60 uppercase tracking-widest">
                  {section.title}
                </span>
              </div>

              {section.items.map((item) => {
                const isNavLink = item.path.startsWith('/');
                const baseClass =
                  'flex items-center gap-3 py-3 px-6 transition-all duration-200';

                let resolvedBadge = item.badge;
                if (user) {
                  if (item.path === '/admin/leave-requests') {
                    resolvedBadge = user.pendingLeaveRequests;
                  } else if (item.path === '/admin/notice-requests') {
                    resolvedBadge = typeof pendingNoticeCount === 'number' ? pendingNoticeCount : (user?.pendingNoticeCount || 0);
                  } else if (item.path === '/admin/updated-link' || item.path === '/employees/updated-link') {
                    resolvedBadge = unreadSubmissionsCount;
                  } else if (item.path === '/admin/allowed-ips') {
                    resolvedBadge = pendingIpCount;
                  } else if (item.path === '/admin/employee-requests' || item.path === '/employees/manager-requests') {
                    resolvedBadge = unreadMessagesCount;
                  }
                }

                if (isNavLink) {
                  return (
                    <NavLink
                      key={item.name}
                      to={item.path}
                      onClick={handleLinkClick}
                      className={({ isActive }) =>
                        `${baseClass} ${isActive
                          ? 'active-link bg-primary/10 text-primary font-bold border-l-4 border-primary rounded-r-lg'
                          : 'text-on-surface-variant hover:bg-surface-container'
                        }`
                      }
                    >
                      <Icon name={item.icon} size={18} />
                      <span className="text-label-md font-label-md flex-1">{item.name}</span>
                      {resolvedBadge !== undefined && resolvedBadge > 0 && (
                        <span className={`${
                          item.path === '/admin/employee-requests' || item.path === '/employees/manager-requests'
                            ? 'bg-red-600 text-white font-extrabold shadow-xs shadow-red-500/50'
                            : 'bg-error text-on-error font-bold'
                        } text-[10px] px-1.5 py-0.5 rounded-full min-w-5 h-5 flex items-center justify-center animate-pulse`}>
                          {resolvedBadge}
                        </span>
                      )}
                    </NavLink>
                  );
                }

                return (

                  <a key={item.name}
                    href={item.path}
                    onClick={handleLinkClick}
                    className={`${baseClass} text-on-surface-variant hover:bg-surface-container`}
                  >
                    <Icon name={item.icon} size={18} />
                    <span className="text-label-md font-label-md flex-1">{item.name}</span>
                    {resolvedBadge !== undefined && resolvedBadge > 0 && (
                      <span className={`${
                        item.path === '/admin/employee-requests' || item.path === '/employees/manager-requests'
                          ? 'bg-red-600 text-white font-extrabold shadow-xs shadow-red-500/50'
                          : 'bg-error text-on-error font-bold'
                      } text-[10px] px-1.5 py-0.5 rounded-full min-w-5 h-5 flex items-center justify-center animate-pulse`}>
                        {resolvedBadge}
                      </span>
                    )}
                  </a>
                );
              })}
            </React.Fragment>
          ))}
        </nav>

        {/* Footer links + logout */}
        <div className="px-6 pt-6 border-t border-outline-variant/30 mt-auto">
          {footerLinks.map((link) => (

            <a key={link.name}
              href={link.path}
              onClick={handleLinkClick}
              className="flex items-center gap-3 text-on-surface-variant hover:text-primary py-2 transition-colors"
            >
              <Icon name={link.icon} size={18} />
              <span className="text-label-md font-label-md">{link.name}</span>
            </a>
          ))}

          <a key="logout" href="#logout" onClick={handleLogout} className="flex items-center gap-3 text-on-surface-variant hover:text-error py-2 transition-colors cursor-pointer font-medium">
            <Icon name="logout" size={18} />
            <span className="text-label-md font-label-md">Logout</span>
          </a>
        </div>
      </aside>

      {/* Top bar */}
      <header className="fixed top-0 right-0 left-0 lg:left-[220px] h-16 bg-surface border-b border-outline-variant/30 flex justify-between items-center px-6 z-40">
        <div className="flex items-center gap-6 flex-1">
          {/* Mobile menu toggle */}
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="text-on-surface-variant hover:bg-surface-container p-2 rounded-full lg:hidden cursor-pointer flex items-center justify-center"
          >
            <Icon name="menu" size={22} />
          </button>

          {/* Search */}
          <div ref={searchRef} className="relative w-full max-w-[448px]">
            <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
            <input
              className="w-full bg-surface-container-low border border-outline-variant/30 rounded-lg py-2 pl-10 pr-10 text-body-md focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
              placeholder={searchPlaceholder}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            )}

            {/* Dropdown search results */}
            {searchQuery.trim() !== '' && isSearchFocused && (() => {
              const query = searchQuery.trim().toLowerCase();
              const filteredPages = searchablePages.filter((page) =>
                page.name.toLowerCase().includes(query) ||
                page.sectionTitle.toLowerCase().includes(query)
              );
              const hasResults = filteredPages.length > 0;

              return (
                <div className="absolute z-[150] top-full mt-1.5 w-full bg-white border border-outline-variant/30 rounded-lg shadow-xl max-h-80 overflow-y-auto custom-scrollbar p-2">
                  {!hasResults ? (
                    <div className="px-4 py-3 text-xs text-on-surface-variant text-center">
                      No pages found for "{searchQuery}"
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {filteredPages.map((page, index) => (
                        <button
                          key={`${page.path}-${index}`}
                          type="button"
                          onClick={() => {
                            navigate(page.path);
                            setSearchQuery('');
                            setIsSearchFocused(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2.5 text-sm text-left hover:bg-surface-container-low rounded-md transition-colors text-on-surface font-medium cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon name={page.icon} size={18} className="text-primary flex-shrink-0" />
                            <span className="truncate text-on-surface font-semibold">{page.name}</span>
                          </div>
                          <span className="text-[10px] font-bold text-on-surface-variant/70 uppercase tracking-wider bg-surface-container px-2 py-0.5 rounded flex-shrink-0 ml-2">
                            {page.sectionTitle}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* User info */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          {/* Employee Task Low Time Reminders Popover (Admin / Subadmin) */}
          {(user?.role === 'admin' || user?.role === 'subadmin') && (
            <TimeIntimationPopover user={user} />
          )}

          {/* Pending Tasks Popover (Admin / Subadmin with Todo permission) */}
          {(user?.role === 'admin' || (user?.role === 'subadmin' && !!user?.permissions?.todo?.view)) && (
            <PendingTasksPopover user={user} />
          )}

          {/* IP Request Alert Bell (Admin / Subadmin with Allowed IPs permission) */}
          {(user?.role === 'admin' || (user?.role === 'subadmin' && !!user?.permissions?.allowedIps?.view)) && (
            <button
              type="button"
              onClick={() => navigate('/admin/allowed-ips')}
              className="relative p-2 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-full transition-colors cursor-pointer flex items-center justify-center"
              title={pendingIpCount > 0 ? `${pendingIpCount} Pending IP Request(s)` : 'Allowed IPs'}
            >
              <Icon name="notifications" size={22} />
              {pendingIpCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-error text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse border-2 border-white">
                  {pendingIpCount > 9 ? '9+' : pendingIpCount}
                </span>
              )}
            </button>
          )}

          {/* Push Notification Bell Button */}
          <PushNotificationButton user={user} />

          {/* Lunch Break Logout Button in Navbar */}
          {(user?.role === 'employee' || config?.brand === 'EMPLOYEE') && !isLunchCompletedToday && isLunchTimeAllowed && (
            <button
              type="button"
              onClick={handleLunchBreakLogout}
              disabled={isLunchLoggingOut}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-lg font-bold text-xs transition-all cursor-pointer shadow-sm shadow-amber-500/20 flex items-center gap-1.5 whitespace-nowrap active:scale-95"
              title="Lunch Break Logout"
            >
              {isLunchLoggingOut ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span className="hidden sm:inline">Starting...</span>
                </>
              ) : (
                <>
                  <Icon name="restaurant" size={16} />
                  <span className="hidden sm:inline">Lunch Break</span>
                </>
              )}
            </button>
          )}

          <div className="h-8 w-[1px] bg-outline-variant/50" />
          <div ref={profileRef} className="flex items-center gap-3 relative">
            {/* Trigger */}
            <div
              className="flex items-center gap-3 cursor-pointer group"
              onClick={() => setIsProfileDropdownOpen(prev => !prev)}
            >
              <div className="text-right">
                <p className="text-label-md font-bold text-on-surface group-hover:text-primary transition-colors">
                  {displayUserName}
                </p>
                <p className="text-[10px] text-on-surface-variant leading-none">{displayRoleLabel}</p>
              </div>
              <div className="w-10 h-10 rounded-full border-2 border-primary overflow-hidden flex items-center justify-center bg-primary/10 text-primary font-bold text-sm select-none uppercase">
                {displayUserPhoto ? (
                  <img
                    src={`${BASE_URL}${displayUserPhoto}`}
                    alt={displayUserName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitials(displayUserName)
                )}
              </div>
              <Icon name="keyboard_arrow_down" size={20} className={`text-on-surface-variant transition-transform duration-200 ${isProfileDropdownOpen ? 'rotate-180' : ''}`} />
            </div>

            {/* Dropdown — now inside the same ref'd wrapper */}
            {isProfileDropdownOpen && (
              <div className="absolute right-0 top-14 w-56 bg-surface border border-primary rounded-lg shadow-lg z-50">
                <div className="p-2">
                  <div className="flex items-center gap-3 p-3 hover:bg-surface-container rounded-lg cursor-pointer" onClick={handleProfileClick}>
                    <Icon name="person" size={20} />
                    <span className="text-label-md font-label-md flex-1">Profile</span>
                  </div>
                  <div className="flex items-center gap-3 p-3 hover:bg-surface-container rounded-lg cursor-pointer" onClick={handleLogout}>
                    <Icon name="logout" size={20} />
                    <span className="text-label-md font-label-md flex-1">Logout</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

      </header>

      {/* Main Content Area */}
      <div className="ml-0 lg:ml-[220px] pt-16 h-screen flex flex-col overflow-hidden">
        {/* Page content */}
        <main className="flex-1 w-full p-3 sm:p-4 overflow-y-auto custom-scrollbar">
          {!isOnline ? <OfflineScreen /> : <Outlet />}
        </main>
      </div>
      {/* Logout Confirmation Modal */}
      {isLogoutConfirmOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsLogoutConfirmOpen(false)} />

          <div className="bg-white rounded-lg shadow-xl w-full max-w-[400px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-error/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="logout" size={22} className="text-error" />
                Confirm Logout
              </h3>
              <button
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 space-y-3 text-sm text-on-surface-variant leading-relaxed text-center sm:text-left">
              <p className="font-medium text-on-surface text-base">
                Are you sure you want to log out?
              </p>
              {(user?.role === 'employee' || config.brand === 'EMPLOYEE') && (
                <p className="text-xs text-error/85 bg-error/5 border border-error/10 p-3 rounded-lg flex items-start gap-2">
                  <Icon name="info" size={16} className="mt-0.5" />
                  <span>Your attendance logout time will be automatically recorded, and any in-progress tasks will be safely paused and set to Pending.</span>
                </p>
              )}
            </div>

            <div className="px-6 py-4 border-t border-outline-variant/20 flex flex-wrap justify-end gap-2 bg-surface-container-low/40">
              <button
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="px-4 py-2 border border-outline-variant/30 text-on-surface hover:bg-surface-container rounded-lg font-bold text-label-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
              {(user?.role === 'employee' || config.brand === 'EMPLOYEE') && !isLunchCompletedToday && isLunchTimeAllowed && (
                <button
                  onClick={handleLunchBreakLogout}
                  disabled={isLunchLoggingOut}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-lg font-bold text-label-md transition-all cursor-pointer shadow-md shadow-amber-500/20 flex items-center gap-1.5"
                >
                  {isLunchLoggingOut ? (
                    <>
                      <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Starting...
                    </>
                  ) : (
                    <>
                      <Icon name="restaurant" size={18} />
                      Lunch Break Logout
                    </>
                  )}
                </button>
              )}
              <button
                onClick={confirmLogout}
                className="px-5 py-2 bg-error text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-error/15"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Layout;