import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import { formatDisplayDate } from "../../../utils/dateFormatter";
import { getEmployeeMe } from "../../../api/employeeService";
import { useToast } from "../../../context/ToastContext";
import { getEmployeeProjects, mapProjectToFrontend } from "../../../api/projectService";

const SERVER_URL = import.meta.env.VITE_IMAGE_URL || "http://localhost:5000";

const Profile = () => {
  const toast = useToast();
  const authUser = useSelector((state) => state.auth.user);
  const [employee, setEmployee] = useState(authUser || null);
  const [isLoading, setIsLoading] = useState(!authUser);
  const [isProjectsLoading, setIsProjectsLoading] = useState(true);
  const [assignedProjects, setAssignedProjects] = useState([]);

  // Load employee profile details and assigned projects
  useEffect(() => {
    if (authUser && !employee) {
      setEmployee(authUser);
    }
  }, [authUser]);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        if (!employee) setIsLoading(true);
        const res = await getEmployeeMe();
        if (res && res.employee) {
          setEmployee(res.employee);
        }
      } catch (err) {
        console.error("Error fetching employee profile:", err);
        toast.error("Failed to load profile details");
      } finally {
        setIsLoading(false);
      }
    };

    const fetchProjects = async () => {
      try {
        setIsProjectsLoading(true);
        const res = await getEmployeeProjects();
        if (res && res.success && res.projects) {
          const mapped = res.projects.map(p => mapProjectToFrontend(p));
          setAssignedProjects(mapped);
        }
      } catch (err) {
        console.error("Failed to load employee projects:", err);
      } finally {
        setIsProjectsLoading(false);
      }
    };

    fetchProfile();
    fetchProjects();
  }, [toast]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-2">
          <Icon name="sync" size={48} className="text-primary animate-spin" />
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="bg-white p-6 rounded-xl border border-outline-variant/30 shadow-sm text-center py-12">
        <Icon name="error" size={48} className="text-error" />
        <p className="text-on-surface-variant font-medium mt-2">Failed to load profile details.</p>
      </div>
    );
  }

  // Helper to format salary
  const formatSalary = (sal) => {
    if (!sal) return "—";
    if (sal.toString().includes("₹")) return sal;
    return `₹${sal}`;
  };

  // ── Calculate experience from joining date ────────────────────────────────────
  const calculateExperience = (joinDateStr) => {
    if (!joinDateStr) return '0 days';
    const join  = new Date(joinDateStr);
    const today = new Date();
    if (isNaN(join.getTime())) return '0 days';

    let years  = today.getFullYear() - join.getFullYear();
    let months = today.getMonth()    - join.getMonth();
    let days   = today.getDate()     - join.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
      days += prevMonthEnd.getDate();
    }
    if (months < 0) {
      years  -= 1;
      months += 12;
    }
    years  = Math.max(0, years);
    months = Math.max(0, months);
    days   = Math.max(0, days);

    if (years >= 1) {
      const y = `${years} yr${years !== 1 ? 's' : ''}`;
      const m = months > 0 ? ` ${months} month${months !== 1 ? 's' : ''}` : '';
      return `${y}${m}`;
    } else if (months >= 1) {
      const m = `${months} month${months !== 1 ? 's' : ''}`;
      const d = days > 0 ? ` ${days} day${days !== 1 ? 's' : ''}` : '';
      return `${m}${d}`;
    } else {
      return `${days} day${days !== 1 ? 's' : ''}`;
    }
  };

  // Photo URL builder
  const getPhotoUrl = (photoPath) => {
    if (!photoPath) return "";
    if (photoPath.startsWith("http")) return photoPath;
    return `${SERVER_URL}${photoPath}`;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-headline-lg font-headline-lg text-on-surface leading-tight">My Profile</h2>
          <FrequentlyAccessedStar
            name="Profile"
            path="/employees/profile"
            icon="person"
            size={22}
          />
        </div>
        <p className="text-body-md text-on-surface-variant mt-1">
          View your registered employee profile details, bank details, and assigned projects.
        </p>
      </div>

      {/* Employee Profile Card */}
      <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
        {/* Banner */}
        <div className="h-24 bg-gradient-to-r from-primary/80 via-primary to-primary/60" />

        {/* Avatar and Name */}
        <div className="pt-2 px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-5 -mt-12">
            <div className="flex-shrink-0">
              {getPhotoUrl(employee.photo) ? (
                <img
                  src={getPhotoUrl(employee.photo)}
                  alt={employee.name}
                  className="w-24 h-24 rounded-2xl object-cover border-4 border-white shadow-md"
                />
              ) : (
                <div className="w-24 h-24 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-extrabold text-3xl border-4 border-white shadow-md">
                  {employee.name?.charAt(0)?.toUpperCase() || '?'}
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 pb-1">
              <h3 className="text-headline-md font-extrabold text-on-surface leading-tight truncate flex items-center gap-2">
                {employee.name}
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-250 text-xs px-2.5 py-0.5 rounded-full font-bold">
                  {calculateExperience(employee.joiningDate)}
                </span>
              </h3>
              <p className="text-body-md text-on-surface-variant font-medium mt-0.5">{employee.position || "—"}</p>
            </div>
          </div>

          {/* Profile Details Grid */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 border-t border-outline-variant/20 pt-6">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Phone Number
              </span>
              <span className="text-sm font-semibold text-on-surface">{employee.phone || "—"}</span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Gender
              </span>
              <span className="text-sm font-semibold text-on-surface">{employee.gender || "—"}</span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Date of Birth
              </span>
              <span className="text-sm font-semibold text-on-surface">
                {employee.dob ? formatDisplayDate(employee.dob) : "—"}
              </span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Joining Date
              </span>
              <span className="text-sm font-semibold text-on-surface">
                {employee.joiningDate ? formatDisplayDate(employee.joiningDate) : "—"}
              </span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Personal Email
              </span>
              <span className="text-sm font-semibold text-on-surface truncate block" title={employee.personalEmail}>
                {employee.personalEmail || "—"}
              </span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Office Email
              </span>
              <span className="text-sm font-semibold text-on-surface truncate block" title={employee.email}>
                {employee.email}
              </span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Current Salary
              </span>
              <span className="text-sm font-semibold text-on-surface">
                {formatSalary(
                  employee.increments && employee.increments.length > 0
                    ? employee.increments[employee.increments.length - 1].amount
                    : employee.salary
                )}
              </span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                City
              </span>
              <span className="text-sm font-semibold text-on-surface">{employee.city || "—"}</span>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                State
              </span>
              <span className="text-sm font-semibold text-on-surface">{employee.state || "—"}</span>
            </div>

            <div className="col-span-1 sm:col-span-2">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                Residential Address
              </span>
              <span className="text-sm font-semibold text-on-surface leading-relaxed">{employee.address || "—"}</span>
            </div>
          </div>

          {/* Bank Details */}
          <div className="mt-6 pt-6 border-t border-outline-variant/20">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary mb-4 flex items-center gap-1.5">
              <Icon name="account_balance" size={18} />
              Bank Account Details
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                  Bank Name
                </span>
                <span className="text-sm font-semibold text-on-surface">{employee.bankName || "—"}</span>
              </div>

              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                  IFSC Code
                </span>
                <span className="text-sm font-semibold text-on-surface">{employee.ifscCode || "—"}</span>
              </div>

              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                  Account Number
                </span>
                <span className="text-sm font-mono font-semibold text-on-surface">{employee.accountNumber || "—"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Proof Documents Card */}
      <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="description" size={20} className="text-primary" />
            <h3 className="font-bold text-sm text-on-surface uppercase tracking-wide">Proof Documents</h3>
          </div>
          <button
            onClick={() => employee.proof && window.open(`${SERVER_URL}${employee.proof}`, '_blank', 'noopener,noreferrer')}
            disabled={!employee.proof}
            className="flex cursor-pointer items-center gap-1 px-4 py-1.5 text-xs font-bold text-primary border border-primary/30 rounded-lg hover:bg-primary hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Icon name="open_in_new" size={16} />
            View ID Proof
          </button>
        </div>
      </div>

      {/* Assigned Projects Table */}
      <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/20 flex items-center gap-2 bg-surface-container/10">
          <Icon name="folder_open" size={20} className="text-primary" />
          <h3 className="font-bold text-sm text-on-surface uppercase tracking-wide">Assigned Projects</h3>
          <span className="ml-auto text-xs font-semibold text-on-surface-variant bg-surface-container px-2.5 py-0.5 rounded-full">
            {assignedProjects.length} project{assignedProjects.length !== 1 ? "s" : ""}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-150">
            <thead>
              <tr className="bg-surface-container/30 border-b border-outline-variant/20">
                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[80px]">
                  S.No.
                </th>
                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Project Name
                </th>
                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                  Project Type
                </th>
                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px] text-center">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isProjectsLoading ? (
                <TableLoader
                  colSpan={4}
                  message="Loading assigned projects..."
                  subMessage="Fetching your project assignments."
                  icon="folder_open"
                />
              ) : assignedProjects.length > 0 ? (
                assignedProjects.map((proj, idx) => (
                  <tr key={proj.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                    <td className="py-3.5 px-5 text-sm font-semibold text-on-surface-variant">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="font-bold text-sm text-on-surface">{proj.name}</span>
                    </td>
                    <td className="py-3.5 px-5 text-sm text-on-surface-variant">
                      {proj.type}
                    </td>
                    <td className="py-3.5 px-5 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          proj.status === "Completed"
                            ? "bg-green-50 text-green-800 border-green-200"
                            : proj.status === "In Progress"
                            ? "bg-blue-50 text-blue-800 border-blue-200"
                            : proj.status === "On Hold"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-gray-100 text-gray-600 border-gray-300"
                        }`}
                      >
                        {proj.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No assigned projects found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Profile;
