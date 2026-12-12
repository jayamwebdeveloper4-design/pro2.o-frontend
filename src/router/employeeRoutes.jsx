import React, { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Loader from '../components/Loader.jsx';

/* Employee Pages (Lazy Loaded for Route Splitting) */
const EmployeeDashboard = lazy(() => import('../pages/employees/pages/Dashborad.jsx'));
const CoordinatorDashboard = lazy(() => import('../pages/employees/pages/CoordinatorDashboard.jsx'));
const MyProject = lazy(() => import('../pages/employees/pages/MyProject.jsx'));
const CoordinatorWork = lazy(() => import('../pages/employees/pages/CoordinatorWork.jsx'));
const OtherWork = lazy(() => import('../pages/employees/pages/OtherWork.jsx'));
const ViewMyProject = lazy(() => import('../pages/employees/pages/MyProjects/ViewMyProject.jsx'));
const MyWork = lazy(() => import('../pages/employees/pages/MyProjects/MyWork.jsx'));
const MySubModule = lazy(() => import('../pages/employees/pages/MyProjects/MySubModule.jsx'));
const MySubModuleWork = lazy(() => import('../pages/employees/pages/MyProjects/MySubModuleWork.jsx'));
const TaskManage = lazy(() => import('../pages/admin/pages/Projects/TaskManage.jsx'));
const ManagerRequest = lazy(() => import('../pages/employees/pages/ManagerRequest.jsx'));
const MyAttendance = lazy(() => import('../pages/employees/pages/MyAttendance.jsx'));
const EmployeeLeaveRequest = lazy(() => import('../pages/employees/pages/LeaveRequest.jsx'));
const EmployeeTimeSheet = lazy(() => import('../pages/employees/pages/TimeSheet.jsx'));
const Profile = lazy(() => import('../pages/employees/pages/Profile.jsx'));
const EmployeeToDoList = lazy(() => import('../pages/employees/pages/EmployeeToDoList.jsx'));
const EmployeeCredentials = lazy(() => import('../pages/employees/pages/Credentials.jsx'));
const GuideHub = lazy(() => import('../pages/admin/pages/MernGuide/GuideHub.jsx'));
const GuideEditorPage = lazy(() => import('../pages/admin/pages/MernGuide/GuideEditorPage.jsx'));
const UpdatedLink = lazy(() => import('../pages/commonPage/UpdatedLink.jsx'));

function EmployeeRoutes() {
  return (
    <React.Suspense fallback={<Loader />}>
      <Routes>
        <Route index element={<EmployeeDashboard />} />
        <Route path="dashboard" element={<EmployeeDashboard />} />
        <Route path="coordinator-dashboard" element={<CoordinatorDashboard />} />
        <Route path="updated-link" element={<UpdatedLink />} />
        <Route path="my-project" element={<MyProject />} />
        <Route path="coordinator-work" element={<CoordinatorWork />} />
        <Route path="other-tasks" element={<OtherWork />} />
        <Route path="other-work" element={<OtherWork />} />
        <Route path="my-project/:projectId" element={<ViewMyProject />} />
        <Route path="my-project/:projectId/my-work" element={<MyWork />} />
        <Route path="my-project/:projectId/my-work/:moduleId/submodules" element={<MySubModule />} />
        <Route path="my-project/:projectId/my-work/:moduleId/submodules/:submoduleId/work" element={<MySubModuleWork />} />
        <Route path="my-project/:projectId/my-work/:moduleId/submodules/:submoduleId/tasks" element={<TaskManage />} />
        <Route path="my-project/:projectId/my-work/:moduleId/submodules/:submoduleId/tasks/:taskId/edit" element={<TaskManage />} />
        <Route path="my-project/:projectId/modules/:moduleId/submodules/:submoduleId/tasks" element={<TaskManage />} />
        <Route path="my-project/:projectId/modules/:moduleId/submodules/:submoduleId/tasks/:taskId/edit" element={<TaskManage />} />
        <Route path="manager-requests" element={<ManagerRequest />} />
        <Route path="attendance" element={<MyAttendance />} />
        <Route path="leave" element={<EmployeeLeaveRequest />} />
        <Route path="resignation" element={<Navigate to="/employees/leave" replace />} />
        <Route path="notice-period" element={<Navigate to="/employees/leave" replace />} />
        <Route path="time-sheet" element={<EmployeeTimeSheet />} />
        <Route path="profile" element={<Profile />} />
        <Route path="todo" element={<EmployeeToDoList />} />
        <Route path="credentials" element={<EmployeeCredentials />} />
        <Route path="guidelines" element={<GuideHub isAdmin={false} />} />
        <Route path="guidelines/:guideId/edit" element={<GuideEditorPage isAdmin={false} />} />
        <Route path="mern-guidelines" element={<GuideHub isAdmin={false} />} />
        <Route path="mern-guidelines/:guideId/edit" element={<GuideEditorPage isAdmin={false} />} />
        <Route path="port-guide" element={<GuideHub isAdmin={false} />} />
        <Route path="port-guide/:guideId/edit" element={<GuideEditorPage isAdmin={false} />} />
      </Routes>
    </React.Suspense>
  );
}

export default React.memo(EmployeeRoutes);
