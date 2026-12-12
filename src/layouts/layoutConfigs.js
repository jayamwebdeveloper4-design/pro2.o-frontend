// src/layouts/layoutConfigs.js

export const frequently = {
  admin: [
    { name: 'Projects', icon: 'business_center', path: '/admin/projects' },
    { name: 'Employees', icon: 'list_alt', path: '/admin/employees' },
    { name: 'Attendance', icon: 'event_available', path: '/admin/attendance' },
    { name: 'Message', icon: 'forum', path: '/admin/employee-requests' },
    { name: 'Admin To-do', icon: 'check_box', path: '/admin/task-todo' },
    { name: 'Updated Link', icon: 'link', path: '/admin/updated-link' },
    { name: 'Allowed IPs', icon: 'security', path: '/admin/allowed-ips' },
  ],
};



export const adminConfig = {
  brand: 'ADMIN',
  subBrand: 'Jayam Web Solution',
  brandIcon: 'business',
  logoutPath: '/admin/login',
  dashboardPath: '/admin/dashboard',
  dashboardLabel: 'Dashboard',
  dashboardIcon: 'dashboard_customize',
  searchPlaceholder: 'Search navigation pages...',
  navSections: [

    {
      id: 'project-manage',
      title: 'Project',
      items: [
        { name: 'Updated Link', icon: 'link', path: '/admin/updated-link' },
        { name: 'Projects', icon: 'business_center', path: '/admin/projects' },
        { name: 'Completed Projects', icon: 'task_alt', path: '/admin/completed-projects' },
        { name: 'Project Type', icon: 'widgets', path: '/admin/project-types' },
        { name: 'Module', icon: 'folder', path: '/admin/prepare-modules' },
        { name: 'Task Templates', icon: 'assignment', path: '/admin/prepare-task' },
        { name: 'Tech Stack', icon: 'code', path: '/admin/technologies' },
      ],
    },
    {
      id: 'coordinator-manage',
      title: 'Coordinator',
      items: [
        { name: 'Coordinator Task', icon: 'assignment', path: '/admin/coordinator-tasks' },
      ],
    },
    {
      id: 'other-task-manage',
      title: 'Other Task',
      items: [
        { name: 'Other Task', icon: 'assignment', path: '/admin/other-tasks' },
      ],
    },
    {
      id: 'employee-manage',
      title: 'Employee',
      items: [
        { name: 'Employees', icon: 'list_alt', path: '/admin/employees' },
        { name: 'Attendance', icon: 'event_available', path: '/admin/attendance' },
        { name: 'Message', icon: 'forum', path: '/admin/employee-requests' },
        // { name: 'Leave Request', icon: 'event_busy', path: '/admin/leave-requests' },
        { name: 'Roles', icon: 'star', path: '/admin/designations' },
        { name: 'Subadmin', icon: 'admin_panel_settings', path: '/admin/subadmins' },
      ],
    },
    {
      id: 'task-manage',
      title: 'Admin Task',
      items: [
        { name: 'Task To-Do', icon: 'check_box', path: '/admin/task-todo' },
      ],
    },
    {
      id: 'client-manage',
      title: 'Client',
      items: [
        { name: 'Client list', icon: 'person', path: '/admin/clients' },
      ],
    },

    {
      id: 'setings-manage',
      title: 'Settings',
      items: [
        { name: 'Holiday List', icon: 'event_available', path: '/admin/holiday-list' },
        { name: 'Allowed IPs', icon: 'security', path: '/admin/allowed-ips' },
        { name: 'Profile', icon: 'account_circle', path: '/admin/profile' },
      ],
    },
    {
      id: 'Credentials-manage',
      title: 'Host Credentials',
      items: [
        {
          name: "Credentials",
          icon: "password",
          path: "/admin/credentials"
        },
        {
          name: "Guidelines",
          path: "/admin/guidelines",
          icon: "menu_book"
        }
      ],
    },

  ],
  footerLinks: [],
};

export const employeeConfig = {
  brand: 'EMPLOYEE',
  subBrand: 'Jayam Web Solution',
  brandIcon: 'badge',
  roleLabel: 'Team Member',
  userName: 'Employee',
  logoutPath: '/employees/login',
  dashboardPath: '/employees/dashboard',
  dashboardLabel: 'Dashboard',
  dashboardIcon: 'dashboard_customize',
  searchPlaceholder: 'Search navigation pages...',
  navSections: [
    {
      id: 'my-work',
      title: 'My Work',
      items: [
        { name: 'My Projects', icon: 'business_center', path: '/employees/my-project' },
        { name: 'CoordinatorWork', icon: 'business_center', path: '/employees/coordinator-work' },
        { name: 'Other Task', icon: 'assignment', path: '/employees/other-tasks' },
        { name: 'Updated Link', icon: 'link', path: '/employees/updated-link' },
        { name: 'Message', icon: 'forum', path: '/employees/manager-requests' },
      ],
    },
    // {
    //   id: 'project-manage',
    //   title: 'Project',
    //   items: [
    //     { name: 'To-do List', icon: 'list', path: '/employees/todo' },
    //   ],
    // },
    {
      id: 'my-info',
      title: 'My Info',
      items: [
        { name: 'Attendance', icon: 'event_available', path: '/employees/attendance' },
        { name: 'Leave Request', icon: 'event_busy', path: '/employees/leave' },
        { name: 'Profile', icon: 'person', path: '/employees/profile' },
        { name: 'Time Sheet', icon: 'receipt', path: '/employees/time-sheet' },
      ],
    },
    {
      id: 'Credentials-manage',
      title: 'Host Credentials',
      items: [
        {
          name: "Credentials",
          icon: "password",
          path: "/employees/credentials"
        },
        {
          name: "Guidelines",
          path: "/employees/guidelines",
          icon: "menu_book"
        }
      ],
    },

  ],
  footerLinks: [],
};