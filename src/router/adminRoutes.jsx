import React, { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Loader from '../components/Loader.jsx';

/* Admin Pages (Lazy Loaded for Route Splitting) */
const AdminDashboard = lazy(() => import('../pages/admin/pages/Dashboard.jsx'));
const Designations = lazy(() => import('../pages/admin/pages/Designations.jsx'));
const Employees = lazy(() => import('../pages/admin/pages/Employees.jsx'));
const AdminAttendance = lazy(() => import('../pages/admin/pages/Attendance/AdminAttendance.jsx'));
const Attendance = lazy(() => import('../pages/admin/pages/Employee/Attendance.jsx'));
const Leave = lazy(() => import('../pages/admin/pages/Employee/Leave.jsx'));
const ViewEmployee = lazy(() => import('../pages/admin/pages/Employee/ViewEmployee.jsx'));
const EmployeesRequest = lazy(() => import('../pages/admin/pages/EmployeesRequest.jsx'));
const LeaveRequest = lazy(() => import('../pages/admin/pages/LeaveRequest.jsx'));
const Clients = lazy(() => import('../pages/admin/pages/Clients.jsx'));
const ProjectsList = lazy(() => import('../pages/admin/pages/ProjectsList.jsx'));
const CompletedProjects = lazy(() => import('../pages/admin/pages/CompletedProjects.jsx'));
const ProjectsAdd = lazy(() => import('../pages/admin/pages/Projects/ProjectsAdd.jsx'));
const CompletedProjectAdd = lazy(() => import('../pages/admin/pages/Projects/CompletedProjectAdd.jsx'));
const TaskManage = lazy(() => import('../pages/admin/pages/Projects/TaskManage.jsx'));
const ViewLogs = lazy(() => import('../pages/admin/pages/Projects/ViewLogs.jsx'));
const ViewProject = lazy(() => import('../pages/admin/pages/Projects/ViewProject.jsx'));
const ModulePage = lazy(() => import('../pages/admin/pages/Projects/ModulePage.jsx'));
const ProjectType = lazy(() => import('../pages/admin/pages/ProjectType.jsx'));
const HolidayList = lazy(() => import('../pages/admin/pages/HolidayList.jsx'));
const Technologies = lazy(() => import('../pages/admin/pages/Technologies.jsx'));
const SubModule = lazy(() => import('../pages/admin/pages/Projects/SubModule.jsx'));
const Tasks = lazy(() => import('../pages/admin/pages/Tasks.jsx'));
const PrepareModule = lazy(() => import('../pages/admin/pages/PrepareModule/PrepareModule.jsx'));
const ToDoList = lazy(() => import('../pages/admin/pages/ToDoList.jsx'));
const TaskTodo = lazy(() => import('../pages/admin/pages/TaskTodo.jsx'));
const CoordinatorTasks = lazy(() => import('../pages/admin/pages/CoordinatorTasks.jsx'));
const OtherTasks = lazy(() => import('../pages/admin/pages/OtherTasks.jsx'));
const AdminProfile = lazy(() => import('../pages/admin/pages/AdminProfile.jsx'));
const Subadmins = lazy(() => import('../pages/admin/pages/Subadmins.jsx'));
const AllowedIPs = lazy(() => import('../pages/admin/pages/AllowedIPs.jsx'));
const IpVerification = lazy(() => import('../pages/admin/pages/IpVerification.jsx'));
const UpdatedLink = lazy(() => import('../pages/commonPage/UpdatedLink.jsx'));
const Credentials = lazy(() => import('../pages/admin/pages/Credentials.jsx'));
const GuideHub = lazy(() => import('../pages/admin/pages/MernGuide/GuideHub.jsx'));
const GuideEditorPage = lazy(() => import('../pages/admin/pages/MernGuide/GuideEditorPage.jsx'));

function SubadminProtectedRoute({ children, permissionKey }) {
  const user = useSelector((state) => state.auth.user);
  if (!user) return <Navigate to="/admin/login" replace />;

  if (user.role === 'subadmin') {
    if (permissionKey === 'profile' || permissionKey === 'subadmins') {
      return <Navigate to="/admin/dashboard" replace />;
    }
  }
  return children;
}

function AdminRoutes() {
  return (
    <React.Suspense fallback={<Loader />}>
      <Routes>
        {/* Dashboard */}
        <Route index element={<AdminDashboard />} />
        <Route path="dashboard" element={<AdminDashboard />} />

        {/* Employees */}
        <Route path="employees" element={<SubadminProtectedRoute permissionKey="employees"><Employees /></SubadminProtectedRoute>} />
        <Route path="attendance" element={<SubadminProtectedRoute permissionKey="attendance"><AdminAttendance /></SubadminProtectedRoute>} />
        <Route path="employees/:employeeId/attendance" element={<SubadminProtectedRoute permissionKey="attendance"><Attendance /></SubadminProtectedRoute>} />
        <Route path="employees/:employeeId/leave" element={<SubadminProtectedRoute permissionKey="leaveRequests"><Leave /></SubadminProtectedRoute>} />
        <Route path="employees/:employeeId" element={<SubadminProtectedRoute permissionKey="employees"><ViewEmployee /></SubadminProtectedRoute>} />

        {/* Employee Requests */}
        <Route path="employee-requests" element={<SubadminProtectedRoute permissionKey="employeeRequests"><EmployeesRequest /></SubadminProtectedRoute>} />
        <Route path="leave-requests" element={<SubadminProtectedRoute permissionKey="leaveRequests"><LeaveRequest /></SubadminProtectedRoute>} />
        <Route path="notice-requests" element={<Navigate to="/admin/employees" replace />} />

        {/* Designations */}
        <Route path="designations" element={<SubadminProtectedRoute permissionKey="roles"><Designations /></SubadminProtectedRoute>} />

        {/* Clients */}
        <Route path="clients" element={<SubadminProtectedRoute permissionKey="clients"><Clients /></SubadminProtectedRoute>} />

        {/* Projects */}
        <Route path="projects" element={<SubadminProtectedRoute permissionKey="projects"><ProjectsList /></SubadminProtectedRoute>} />
        <Route path="projects/add" element={<SubadminProtectedRoute permissionKey="projects"><ProjectsAdd /></SubadminProtectedRoute>} />
        <Route path="projects/:projectId" element={<SubadminProtectedRoute permissionKey="projects"><ViewProject /></SubadminProtectedRoute>} />
        <Route path="projects/:projectId/edit" element={<SubadminProtectedRoute permissionKey="projects"><ProjectsAdd /></SubadminProtectedRoute>} />

        {/* Completed Projects */}
        <Route path="completed-projects" element={<SubadminProtectedRoute permissionKey="projects"><CompletedProjects /></SubadminProtectedRoute>} />
        <Route path="completed-projects/add" element={<SubadminProtectedRoute permissionKey="projects"><CompletedProjectAdd /></SubadminProtectedRoute>} />
        <Route path="completed-projects/:projectId/edit" element={<SubadminProtectedRoute permissionKey="projects"><CompletedProjectAdd /></SubadminProtectedRoute>} />

        {/* Modules */}
        <Route path="projects/:projectId/modules" element={<SubadminProtectedRoute permissionKey="projects"><ModulePage /></SubadminProtectedRoute>} />
        <Route path="projects/:projectId/modules/:moduleId" element={<SubadminProtectedRoute permissionKey="projects"><SubModule /></SubadminProtectedRoute>} />

        {/* Submodules */}
        <Route
          path="projects/:projectId/modules/:moduleId/submodules/:submoduleId"
          element={<SubadminProtectedRoute permissionKey="projects"><TaskManage /></SubadminProtectedRoute>}
        />

        {/* Tasks */}
        <Route
          path="projects/:projectId/modules/:moduleId/submodules/:submoduleId/tasks"
          element={<SubadminProtectedRoute permissionKey="projects"><TaskManage /></SubadminProtectedRoute>}
        />
        <Route
          path="projects/:projectId/modules/:moduleId/submodules/:submoduleId/tasks/:taskId/edit"
          element={<SubadminProtectedRoute permissionKey="projects"><TaskManage /></SubadminProtectedRoute>}
        />

        {/* Logs */}
        <Route
          path="projects/:projectId/modules/:moduleId/submodules/:submoduleId/logs"
          element={<SubadminProtectedRoute permissionKey="projects"><ViewLogs /></SubadminProtectedRoute>}
        />

        {/* Project Types */}
        <Route path="project-types" element={<SubadminProtectedRoute permissionKey="projectTypes"><ProjectType /></SubadminProtectedRoute>} />

        {/* Prepare Modules */}
        <Route path="prepare-modules" element={<SubadminProtectedRoute permissionKey="module"><PrepareModule /></SubadminProtectedRoute>} />

        {/* Tasks */}
        <Route path="prepare-task" element={<SubadminProtectedRoute permissionKey="taskTemplates"><Tasks /></SubadminProtectedRoute>} />

        {/* Holidays */}
        <Route path="holiday-list" element={<SubadminProtectedRoute permissionKey="holidayList"><HolidayList /></SubadminProtectedRoute>} />

        {/* Technologies */}
        <Route path="technologies" element={<SubadminProtectedRoute permissionKey="techStack"><Technologies /></SubadminProtectedRoute>} />

        {/* Updated Link */}
        <Route path="updated-link" element={<SubadminProtectedRoute permissionKey="updatedLink"><UpdatedLink /></SubadminProtectedRoute>} />

        {/* To-Do List */}
        <Route path="todo" element={<SubadminProtectedRoute permissionKey="todo"><ToDoList /></SubadminProtectedRoute>} />
        <Route path="task-todo" element={<SubadminProtectedRoute permissionKey="todo"><TaskTodo /></SubadminProtectedRoute>} />
        <Route path="coordinator-tasks" element={<CoordinatorTasks />} />
        <Route path="other-tasks" element={<OtherTasks />} />

        {/* Admin Profile */}
        <Route path="profile" element={<SubadminProtectedRoute permissionKey="profile"><AdminProfile /></SubadminProtectedRoute>} />

        {/* Subadmins */}
        <Route path="subadmins" element={<SubadminProtectedRoute permissionKey="subadmins"><Subadmins /></SubadminProtectedRoute>} />

        {/* Allowed IPs */}
        <Route path="allowed-ips" element={<SubadminProtectedRoute permissionKey="allowedIps"><AllowedIPs /></SubadminProtectedRoute>} />
        <Route path="ip-approval" element={<IpVerification />} />

        {/* Credentials */}
        <Route path="credentials" element={<Credentials />} />

        {/* Guidelines & Documentation */}
        <Route path="guidelines" element={<GuideHub />} />
        <Route path="guidelines/add" element={<GuideEditorPage />} />
        <Route path="guidelines/:guideId/edit" element={<GuideEditorPage />} />

        {/* Backward-compatible aliases */}
        <Route path="mern-guidelines" element={<GuideHub />} />
        <Route path="mern-guidelines/add" element={<GuideEditorPage />} />
        <Route path="mern-guidelines/:guideId/edit" element={<GuideEditorPage />} />
        <Route path="port-guide" element={<GuideHub />} />
        <Route path="port-guide/add" element={<GuideEditorPage />} />
        <Route path="port-guide/:guideId/edit" element={<GuideEditorPage />} />
      </Routes>
    </React.Suspense>
  );
}

export default React.memo(AdminRoutes);
