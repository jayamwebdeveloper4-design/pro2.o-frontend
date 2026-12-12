import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import { TableLoader } from "../../../components/Loader";
import Pagination from "../../../components/Pagination";
import { useToast } from "../../../context/ToastContext";
import { useConfirmation } from "../../../context/ConfirmationContext";
import {
  getCredentials,
  createCredential,
  updateCredential,
  deleteCredential,
  bulkDeleteCredentials,
  bulkAssignEmployees
} from "../../../api/credentialsService";
import { getEmployees } from "../../../api/employeeService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

// Helper to resolve backend image and upload URLs
const getFileURL = (pathStr) => {
  if (!pathStr) return '';
  if (pathStr.startsWith('http://') || pathStr.startsWith('https://') || pathStr.startsWith('data:')) return pathStr;
  const backendBase = (import.meta.env.VITE_IMAGE_URL || 'http://localhost:3014/projectManagement-backend').replace(/\/+$/, '');
  const cleanPath = pathStr.replace(/\\/g, '/');
  return `${backendBase}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
};

const Credentials = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();

  // State
  const [credentials, setCredentials] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState("all");

  // Selection states for bulk actions
  const [selectedCredIds, setSelectedCredIds] = useState([]);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCredentials, setTotalCredentials] = useState(0);
  const PAGE_SIZE = 20;

  // Visibility toggles for passwords in table (id -> boolean)
  const [visiblePasswords, setVisiblePasswords] = useState({});

  // Submission guards
  const { isSubmitting: isSaving, guard: guardSubmit } = useSubmitGuard();
  const { isSubmitting: isSavingEmployees, guard: guardEmployeeAccess } = useSubmitGuard();
  const { isSubmitting: isBulkSaving, guard: guardBulkSubmit } = useSubmitGuard();

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Form inputs
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [url, setUrl] = useState("");
  const [selectedEmployees, setSelectedEmployees] = useState([]); // array of employee IDs
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [employeeSearchInModal, setEmployeeSearchInModal] = useState("");

  // Employee Access (user2 action) Modal State
  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [activeCredForEmployees, setActiveCredForEmployees] = useState(null);
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState([]);
  const [searchSelectedEmployees, setSearchSelectedEmployees] = useState("");
  const [searchNonSelectedEmployees, setSearchNonSelectedEmployees] = useState("");

  // Bulk Assign Modal State
  const [isBulkAssignModalOpen, setIsBulkAssignModalOpen] = useState(false);
  const [bulkAssignedEmployeeIds, setBulkAssignedEmployeeIds] = useState([]);
  const [bulkAssignMode, setBulkAssignMode] = useState("add"); // "add" | "replace"
  const [searchBulkSelected, setSearchBulkSelected] = useState("");
  const [searchBulkNonSelected, setSearchBulkNonSelected] = useState("");

  // Debounce search input to avoid spamming the backend
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Reset to first page & clear selection when search/filter changes
  useEffect(() => {
    setCurrentPage(1);
    setSelectedCredIds([]);
  }, [debouncedSearch, selectedEmployeeFilter]);

  // Clear selection on page change
  useEffect(() => {
    setSelectedCredIds([]);
  }, [currentPage]);

  // Load active employee list once on mount
  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      const empRes = await getEmployees().catch(() => ({ success: false, employees: [] }));
      if (empRes.success || Array.isArray(empRes.employees)) {
        const activeEmps = (empRes.employees || []).filter(
          (e) => e.status !== "Inactive" && e.status !== "Relieved"
        );
        setEmployees(activeEmps);
      }
    } catch (error) {
      console.error("fetchEmployees error:", error);
    }
  };

  // Fetch paginated credentials from backend
  const fetchCredentialsList = async () => {
    try {
      setIsLoading(true);
      const res = await getCredentials({
        page: currentPage,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        employee: selectedEmployeeFilter !== "all" ? selectedEmployeeFilter : undefined
      }).catch(() => ({ success: false, data: [] }));

      if (res.success || Array.isArray(res.credentials || res.data)) {
        const rawCreds = res.credentials || res.data || [];
        const cleanedCreds = rawCreds.map((c) => ({
          ...c,
          EmployeeName: (c.EmployeeName || []).filter(
            (entry) =>
              entry.name &&
              (typeof entry.name !== "object" ||
                (entry.name.status !== "Inactive" && entry.name.status !== "Relieved"))
          )
        }));
        setCredentials(cleanedCreds);

        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalCredentials(res.pagination.totalItems ?? res.pagination.totalCredentials ?? 0);
        } else if (res.total !== undefined) {
          setTotalPages(res.totalPages || 1);
          setTotalCredentials(res.total || 0);
        } else {
          setTotalPages(1);
          setTotalCredentials(cleanedCreds.length);
        }
      }
    } catch (error) {
      console.error("fetchCredentialsList error:", error);
      toast.error("Failed to load credentials data.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCredentialsList();
  }, [currentPage, debouncedSearch, selectedEmployeeFilter]);

  // Toggle single row password visibility
  const toggleRowPassword = (id) => {
    setVisiblePasswords((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Copy text to clipboard
  const handleCopy = (text, label) => {
    if (!text) {
      toast.error(`No ${label.toLowerCase()} to copy`);
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => toast.success(`${label} copied to clipboard!`),
      () => toast.error(`Failed to copy ${label.toLowerCase()}`)
    );
  };

  // Open modal for Add
  const openAddModal = () => {
    setEditingItem(null);
    setUsername("");
    setPassword("");
    setUrl("");
    setSelectedEmployees([]);
    setIsPasswordVisible(false);
    setEmployeeSearchInModal("");
    setIsModalOpen(true);
  };

  // Open modal for Edit
  const openEditModal = (item) => {
    setEditingItem(item);
    setUsername(item.username || item.usernamne || "");
    setPassword(item.password || "");
    setUrl(item.url || "");
    // Extract active employee IDs
    const empIds = (item.EmployeeName || [])
      .filter((entry) => {
        const emp = entry.name;
        if (!emp) return false;
        if (typeof emp === "object") {
          return emp.status !== "Inactive" && emp.status !== "Relieved";
        }
        return true;
      })
      .map((entry) => (typeof entry.name === "object" ? entry.name?._id : entry.name))
      .filter(Boolean);
    setSelectedEmployees(empIds);
    setIsPasswordVisible(false);
    setEmployeeSearchInModal("");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
  };

  // Generate strong random password
  const handleGeneratePassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*+?";
    let generated = "";
    for (let i = 0; i < 14; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(generated);
    setIsPasswordVisible(true);
    toast.success("Generated strong password!");
  };

  // Toggle employee selection
  const handleToggleEmployee = (id) => {
    setSelectedEmployees((prev) =>
      prev.includes(id) ? prev.filter((empId) => empId !== id) : [...prev, id]
    );
  };

  // Select all / Deselect all employees
  const handleSelectAllEmployees = () => {
    if (selectedEmployees.length === employees.length) {
      setSelectedEmployees([]);
    } else {
      setSelectedEmployees(employees.map((e) => e._id));
    }
  };

  // Handle Form Submit (Add / Edit)
  const handleSubmit = guardSubmit(async (e) => {
    e.preventDefault();
    if (!url.trim()) {
      toast.error("Login Link is required.");
      return;
    }
    if (!username.trim()) {
      toast.error("Username is required.");
      return;
    }
    if (!password.trim()) {
      toast.error("Password is required.");
      return;
    }

    try {
      const payload = {
        username: username.trim(),
        password: password.trim(),
        url: url.trim(),
        EmployeeName: selectedEmployees.map((id) => ({ name: id }))
      };

      if (editingItem) {
        const res = await updateCredential(editingItem._id, payload);
        if (res.success) {
          toast.success("Credential updated successfully.");
          fetchCredentialsList();
          closeModal();
        } else {
          toast.error(res.message || "Failed to update credential.");
        }
      } else {
        const res = await createCredential(payload);
        if (res.success) {
          toast.success("Credential created successfully.");
          setCurrentPage(1);
          fetchCredentialsList();
          closeModal();
        } else {
          toast.error(res.message || "Failed to create credential.");
        }
      }
    } catch (error) {
      console.error("Submit credential error:", error);
      toast.error(error.response?.data?.message || "Operation failed.");
    }
  });

  // Handle Delete
  const handleDelete = (item) => {
    confirm({
      title: "Delete Credential",
      message: `Are you sure you want to permanently delete credentials for "${item.url || item.username}"? Employees with access will immediately lose it.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteCredential(item._id);
          if (res.success) {
            toast.success("Credential deleted successfully.");
            if (credentials.length === 1 && currentPage > 1) {
              setCurrentPage((prev) => prev - 1);
            } else {
              fetchCredentialsList();
            }
          } else {
            toast.error(res.message || "Failed to delete credential.");
          }
        } catch (error) {
          console.error("Delete credential error:", error);
          toast.error(error.response?.data?.message || "Failed to delete credential.");
        }
      }
    });
  };

  // Credentials list from server (already filtered and paginated)
  const displayedCredentials = credentials;

  // Bulk selection helpers for current page
  const isAllPageSelected =
    displayedCredentials.length > 0 &&
    displayedCredentials.every((c) => selectedCredIds.includes(c._id));

  const isSomePageSelected =
    displayedCredentials.some((c) => selectedCredIds.includes(c._id)) && !isAllPageSelected;

  const handleSelectAllPage = () => {
    if (isAllPageSelected) {
      const pageIds = new Set(displayedCredentials.map((c) => c._id));
      setSelectedCredIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const pageIds = displayedCredentials.map((c) => c._id);
      setSelectedCredIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleToggleSelectCred = (id) => {
    if (!id) return;
    setSelectedCredIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Bulk Delete
  const handleBulkDelete = () => {
    if (selectedCredIds.length === 0) return;
    confirm({
      title: "Delete Selected Credentials",
      message: `Are you sure you want to permanently delete ${selectedCredIds.length} selected credentials? Employees with access will immediately lose it. This action cannot be undone.`,
      confirmText: `Delete ${selectedCredIds.length} Credentials`,
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await bulkDeleteCredentials(selectedCredIds);
          if (res.success) {
            toast.success(res.message || `Deleted ${selectedCredIds.length} credentials successfully.`);
            setSelectedCredIds([]);
            if (credentials.length === selectedCredIds.length && currentPage > 1) {
              setCurrentPage((prev) => prev - 1);
            } else {
              fetchCredentialsList();
            }
          } else {
            toast.error(res.message || "Failed to delete selected credentials.");
          }
        } catch (error) {
          console.error("Bulk delete error:", error);
          toast.error(error.response?.data?.message || "Failed to delete selected credentials.");
        }
      }
    });
  };

  // Bulk Assign Modal Controls
  const openBulkAssignModal = () => {
    if (selectedCredIds.length === 0) return;
    setBulkAssignedEmployeeIds([]);
    setBulkAssignMode("add");
    setSearchBulkSelected("");
    setSearchBulkNonSelected("");
    setIsBulkAssignModalOpen(true);
  };

  const closeBulkAssignModal = () => {
    setIsBulkAssignModalOpen(false);
    setBulkAssignedEmployeeIds([]);
  };

  const handleBulkAssignEmployee = (id) => {
    setBulkAssignedEmployeeIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleBulkUnassignEmployee = (id) => {
    setBulkAssignedEmployeeIds((prev) => prev.filter((empId) => empId !== id));
  };

  const handleBulkAssignAllEmployees = () => {
    setBulkAssignedEmployeeIds(employees.map((e) => e._id));
  };

  const handleBulkUnassignAllEmployees = () => {
    setBulkAssignedEmployeeIds([]);
  };

  const handleSaveBulkAssign = guardBulkSubmit(async () => {
    if (selectedCredIds.length === 0) return;
    if (bulkAssignedEmployeeIds.length === 0 && bulkAssignMode === "add") {
      toast.error("Please select at least one employee to assign.");
      return;
    }

    try {
      const res = await bulkAssignEmployees({
        ids: selectedCredIds,
        employeeIds: bulkAssignedEmployeeIds,
        mode: bulkAssignMode
      });

      if (res.success) {
        toast.success(res.message || `Updated employee access for ${selectedCredIds.length} credentials.`);
        closeBulkAssignModal();
        setSelectedCredIds([]);
        fetchCredentialsList();
      } else {
        toast.error(res.message || "Failed to update employee access.");
      }
    } catch (error) {
      console.error("Bulk assign error:", error);
      toast.error(error.response?.data?.message || "Failed to update employee access.");
    }
  });

  // Dual column separation for Bulk Assign Modal
  const bulkSelectedEmployeesList = employees.filter((emp) => bulkAssignedEmployeeIds.includes(emp._id));
  const bulkNonSelectedEmployeesList = employees.filter((emp) => !bulkAssignedEmployeeIds.includes(emp._id));

  const filteredBulkSelected = bulkSelectedEmployeesList.filter((emp) => {
    if (!searchBulkSelected.trim()) return true;
    const q = searchBulkSelected.toLowerCase();
    return (
      (emp.name && emp.name.toLowerCase().includes(q)) ||
      (emp.email && emp.email.toLowerCase().includes(q)) ||
      (emp.position && emp.position.toLowerCase().includes(q))
    );
  });

  const filteredBulkNonSelected = bulkNonSelectedEmployeesList.filter((emp) => {
    if (!searchBulkNonSelected.trim()) return true;
    const q = searchBulkNonSelected.toLowerCase();
    return (
      (emp.name && emp.name.toLowerCase().includes(q)) ||
      (emp.email && emp.email.toLowerCase().includes(q)) ||
      (emp.position && emp.position.toLowerCase().includes(q))
    );
  });

  // Open Employee Access Modal (Triggered by user2 icon)
  const handleOpenEmployeeModal = (cred) => {
    setActiveCredForEmployees(cred);
    const empIds = (cred.EmployeeName || [])
      .filter((entry) => {
        const emp = entry.name;
        if (!emp) return false;
        if (typeof emp === "object") {
          return emp.status !== "Inactive" && emp.status !== "Relieved";
        }
        return true;
      })
      .map((entry) => (typeof entry.name === "object" ? entry.name?._id : entry.name))
      .filter(Boolean);
    setAssignedEmployeeIds(empIds);
    setSearchSelectedEmployees("");
    setSearchNonSelectedEmployees("");
    setIsEmployeeModalOpen(true);
  };

  const handleCloseEmployeeModal = () => {
    setIsEmployeeModalOpen(false);
    setActiveCredForEmployees(null);
    setAssignedEmployeeIds([]);
  };

  // Move employee to Selected (Assign)
  const handleAssignEmployee = (id) => {
    setAssignedEmployeeIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  // Move employee to Non-Selected (Unassign)
  const handleUnassignEmployee = (id) => {
    setAssignedEmployeeIds((prev) => prev.filter((empId) => empId !== id));
  };

  // Select all employees
  const handleAssignAllEmployees = () => {
    setAssignedEmployeeIds(employees.map((e) => e._id));
  };

  // Deselect all employees
  const handleUnassignAllEmployees = () => {
    setAssignedEmployeeIds([]);
  };

  // Save employee access changes
  const handleSaveEmployeeAccess = guardEmployeeAccess(async () => {
    if (!activeCredForEmployees) return;
    try {
      const payload = {
        EmployeeName: assignedEmployeeIds.map((id) => ({ name: id }))
      };
      const res = await updateCredential(activeCredForEmployees._id, payload);
      if (res.success) {
        toast.success("Employee permissions updated successfully.");
        const updated = res.credential || res.data;
        if (updated) {
          setCredentials((prev) =>
            prev.map((c) => (c._id === activeCredForEmployees._id ? updated : c))
          );
        } else {
          fetchCredentialsList();
        }
        handleCloseEmployeeModal();
      } else {
        toast.error(res.message || "Failed to update employee permissions.");
      }
    } catch (error) {
      console.error("Save employee access error:", error);
      toast.error(error.response?.data?.message || "Failed to update employee permissions.");
    }
  });

  // Dual column separation: Selected vs Non-Selected
  const selectedEmployeesList = employees.filter((emp) => assignedEmployeeIds.includes(emp._id));
  const nonSelectedEmployeesList = employees.filter((emp) => !assignedEmployeeIds.includes(emp._id));

  const filteredSelected = selectedEmployeesList.filter((emp) => {
    if (!searchSelectedEmployees.trim()) return true;
    const q = searchSelectedEmployees.toLowerCase();
    return (
      (emp.name && emp.name.toLowerCase().includes(q)) ||
      (emp.email && emp.email.toLowerCase().includes(q)) ||
      (emp.position && emp.position.toLowerCase().includes(q))
    );
  });

  const filteredNonSelected = nonSelectedEmployeesList.filter((emp) => {
    if (!searchNonSelectedEmployees.trim()) return true;
    const q = searchNonSelectedEmployees.toLowerCase();
    return (
      (emp.name && emp.name.toLowerCase().includes(q)) ||
      (emp.email && emp.email.toLowerCase().includes(q)) ||
      (emp.position && emp.position.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">
              Credentials
            </h2>
            <FrequentlyAccessedStar
              name="Credentials"
              path="/admin/credentials"
              icon="password"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Store and manage company login accounts and assign access permissions to specific employees.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="px-5 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
        >
          <Icon name="add_circle" size={18} />
          Add Credential
        </button>
      </div>

      {/* Toolbar - Search & Filter */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        {/* Search */}
        <div className="relative w-full md:w-[350px] lg:w-[420px] flex-shrink-0">
          <Icon
            name="search"
            size={20}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by URL, username, or employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setDebouncedSearch("");
                setCurrentPage(1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>

        {/* Employee Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
            Employee:
          </span>
          <select
            value={selectedEmployeeFilter}
            onChange={(e) => {
              setSelectedEmployeeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-11 bg-white border border-outline-variant/30 rounded-lg px-3 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
          >
            <option value="all">All Employees ({employees.length})</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.name} ({emp.position || "Employee"})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedCredIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-primary/10 border border-primary/25 rounded-xl shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-primary text-white text-xs font-bold flex items-center justify-center shadow-xs">
              {selectedCredIds.length}
            </div>
            <span className="text-sm font-bold text-on-surface">
              {selectedCredIds.length} {selectedCredIds.length === 1 ? "credential" : "credentials"} selected
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Bulk Assign */}
            <button
              type="button"
              onClick={openBulkAssignModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer"
              title="Assign employee access to selected credentials"
            >
              <Icon name="person_add" size={16} />
              <span>Assign Employees</span>
            </button>

            {/* Bulk Delete */}
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-error hover:bg-error/90 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer"
              title="Permanently delete selected credentials"
            >
              <Icon name="delete" size={16} />
              <span>Delete Selected ({selectedCredIds.length})</span>
            </button>

            {/* Clear Selection */}
            <button
              type="button"
              onClick={() => setSelectedCredIds([])}
              className="px-3 py-2 text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Table Section */}
      <div className="bg-white rounded-xl shadow-xs border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[850px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3 px-3 text-center w-[44px]">
                  <input
                    type="checkbox"
                    className="rounded border-outline-variant text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                    checked={isAllPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = isSomePageSelected;
                    }}
                    onChange={handleSelectAllPage}
                    title="Select All on Page"
                  />
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                  S.No.
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[180px]">
                  Account / Service
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[160px]">
                  Username
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[180px]">
                  Password
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[220px]">
                  Assigned Employees
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[140px]">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={7}
                  message="Loading credentials..."
                  subMessage="Fetching encrypted login credentials and employee permissions."
                  icon="key"
                />
              ) : displayedCredentials.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-on-surface-variant">
                    <div className="flex flex-col items-center justify-center gap-3 max-w-[400px] mx-auto">
                      <div className="w-14 h-14 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant/60">
                        <Icon name="password" size={28} />
                      </div>
                      <p className="text-base font-semibold text-on-surface">No credentials found</p>
                      <p className="text-xs text-on-surface-variant text-center leading-relaxed">
                        {searchTerm || selectedEmployeeFilter !== "all"
                          ? "Try adjusting your search criteria or employee filter."
                          : "Get started by adding your first credential and assigning employees."}
                      </p>
                      {!searchTerm && selectedEmployeeFilter === "all" && (
                        <button
                          onClick={openAddModal}
                          className="mt-2 px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
                        >
                          <Icon name="add" size={16} />
                          Add Credential
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                displayedCredentials.map((cred, index) => {
                  const isPassVisible = !!visiblePasswords[cred._id];
                  const uname = cred.username || cred.usernamne || "";
                  const assignedCount = cred.EmployeeName?.length || 0;
                  const isSelected = selectedCredIds.includes(cred._id);

                  return (
                    <tr
                      key={cred._id}
                      className={`transition-colors ${
                        isSelected
                          ? "bg-primary/5 hover:bg-primary/10"
                          : "hover:bg-surface-container-lowest"
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="rounded border-outline-variant text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                          checked={isSelected}
                          onChange={() => handleToggleSelectCred(cred._id)}
                          title={`Select ${cred.url || cred.username}`}
                        />
                      </td>

                      {/* S.No */}
                      <td className="py-3 px-4 text-xs font-medium text-on-surface-variant">
                        {(currentPage - 1) * PAGE_SIZE + index + 1}
                      </td>

                      {/* Login Link / Account */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                            <Icon name="lock" size={16} />
                          </div>
                          <div className="min-w-0">
                            {cred.url ? (
                              <a
                                href={cred.url.startsWith("http") ? cred.url : `https://${cred.url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm font-semibold text-primary hover:underline flex items-center gap-1.5 inline-flex"
                              >
                                <span className="truncate max-w-[200px]">{cred.url}</span>
                                <Icon name="open_in_new" size={13} />
                              </a>
                            ) : (
                              <span className="text-xs text-on-surface-variant/50 italic">—</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Username */}
                      <td className="py-3 px-4">
                        {uname ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-mono text-on-surface font-medium selection:bg-primary/20">
                              {uname}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(uname, "Username")}
                              title="Copy username"
                              className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                            >
                              <Icon name="content_copy" size={15} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-on-surface-variant/50 italic">—</span>
                        )}
                      </td>

                      {/* Password */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-mono text-on-surface font-semibold tracking-wider">
                            {isPassVisible ? cred.password : "••••••••••••"}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRowPassword(cred._id)}
                            title={isPassVisible ? "Hide password" : "Show password"}
                            className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                          >
                            <Icon name={isPassVisible ? "visibility_off" : "visibility"} size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(cred.password, "Password")}
                            title="Copy password"
                            className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                          >
                            <Icon name="content_copy" size={15} />
                          </button>
                        </div>
                      </td>


                      {/* Assigned Employees */}
                      <td className="py-3 px-4">
                        {assignedCount === 0 ? (
                          <button
                            type="button"
                            onClick={() => handleOpenEmployeeModal(cred)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/10 text-amber-700 border border-amber-500/20 hover:bg-amber-500/20 transition-all cursor-pointer text-left group"
                            title="Click to manage employee access"
                          >
                            <Icon name="warning" size={13} />
                            <span>No employees assigned</span>
                            <span className="text-[11px] font-bold text-primary group-hover:underline ml-1">
                              + Assign
                            </span>
                          </button>
                        ) : (
                          <div
                            onClick={() => handleOpenEmployeeModal(cred)}
                            className="flex flex-wrap items-center gap-1.5 max-w-[260px] cursor-pointer group"
                            title="Click to manage employee access"
                          >
                            {cred.EmployeeName.slice(0, 3).map((empEntry, idx) => {
                              const emp = empEntry.name;
                              const empName = typeof emp === "object" ? emp?.name : "Employee";
                              const empId = typeof emp === "object" ? emp?._id || emp?.id : null;
                              return (
                                <a
                                  key={idx}
                                  href={empId ? `/admin/employees/${empId}` : undefined}
                                  onClick={(e) => {
                                    if (empId) {
                                      e.stopPropagation();
                                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                                      e.preventDefault();
                                      navigate(`/admin/employees/${empId}`);
                                    }
                                  }}
                                  title={`View ${empName}'s profile`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold text-on-surface bg-surface-container hover:bg-primary hover:text-white border border-outline-variant/30 hover:border-primary transition-all"
                                >
                                  <Icon name="person" size={12} />
                                  <span className="truncate max-w-[90px]">{empName}</span>
                                </a>
                              );
                            })}
                            {assignedCount > 3 && (
                              <span
                                title={cred.EmployeeName.map((e) => e.name?.name || "Employee").join(", ")}
                                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-bold bg-surface-container text-on-surface-variant border border-outline-variant/30 group-hover:bg-surface-container-high transition-colors"
                              >
                                +{assignedCount - 3} more
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEmployeeModal(cred)}
                            className="p-1.5 rounded-lg text-secondary hover:bg-secondary/10 hover:text-primary transition-colors cursor-pointer"
                            title="Manage Employee Access (Select/Unselect)"
                          >
                            <Icon name="user2" size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(cred)}
                            className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                            title="Edit Credential"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cred)}
                            className="p-1.5 rounded-lg text-error hover:bg-error/10 transition-colors cursor-pointer"
                            title="Delete Credential"
                          >
                            <Icon name="delete" size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Reusable Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCredentials}
          pageSize={PAGE_SIZE}
          onPageChange={(page) => setCurrentPage(page)}
          itemLabel="credentials"
          isLoading={isLoading}
        />
      </div>

      {/* Add / Edit Credential Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={closeModal}
          />

          {/* Modal Container */}
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[560px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30 my-auto">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/30">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name={editingItem ? "edit" : "add_circle"} size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-on-surface">
                    {editingItem ? "Edit Credential" : "Add New Credential"}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {editingItem
                      ? "Update credential details and manage employee access."
                      : "Enter login credentials and assign access to employees."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleSubmit} autoComplete="off" className="flex flex-col flex-1 overflow-hidden">
              {/* Hidden inputs to prevent browser autofill */}
              <input type="text" style={{ display: "none" }} tabIndex={-1} aria-hidden="true" autoComplete="off" />
              <input type="password" style={{ display: "none" }} tabIndex={-1} aria-hidden="true" autoComplete="new-password" />

              <div className="p-6 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
                {/* URL / Login Link */}
                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                    Login Link <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <Icon
                      name="link"
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                    />
                    <input
                      type="text"
                      name="credential_service_url"
                      autoComplete="off"
                      required
                      placeholder="e.g. https://aws.amazon.com or portal.example.com"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="w-full h-11 bg-surface-container-low border border-outline-variant/40 rounded-lg pl-10 pr-3.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                {/* Username */}
                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                    Username <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <Icon
                      name="person"
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                    />
                    <input
                      type="text"
                      name="credential_account_username"
                      autoComplete="new-password"
                      required
                      placeholder="e.g. admin or root_user"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full h-11 bg-surface-container-low border border-outline-variant/40 rounded-lg pl-10 pr-3.5 text-sm text-on-surface font-mono focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                      Password <span className="text-error">*</span>
                    </label>
                  </div>
                  <div className="relative">
                    <Icon
                      name="key"
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                    />
                    <input
                      type={isPasswordVisible ? "text" : "password"}
                      name="credential_account_password"
                      autoComplete="new-password"
                      required
                      placeholder="Enter password or secret key"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full h-11 bg-surface-container-low border border-outline-variant/40 rounded-lg pl-10 pr-11 text-sm text-on-surface font-mono focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setIsPasswordVisible(!isPasswordVisible)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                      title={isPasswordVisible ? "Hide password" : "Show password"}
                    >
                      <Icon name={isPasswordVisible ? "visibility_off" : "visibility"} size={18} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3.5 border-t border-outline-variant/20 flex items-center justify-end gap-3 bg-surface-container/30">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSaving}
                  className="px-4 py-2 text-sm font-semibold text-on-surface-variant hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-primary text-white text-sm font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSaving && (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {editingItem ? "Update Credential" : "Save Credential"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Access Management Modal (Dual-Column: Selected vs Non-Selected) */}
      {isEmployeeModalOpen && activeCredForEmployees && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={handleCloseEmployeeModal}
          />

          {/* Modal Container */}
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30 my-auto animate-scale-in">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name="user2" size={22} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-on-surface">
                      Manage Employee Access
                    </h3>
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-primary/10 text-primary border border-primary/20 truncate max-w-[200px]">
                      {activeCredForEmployees.url || activeCredForEmployees.username}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Select which employees can view login credentials for this account in their portal.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseEmployeeModal}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body - Two-Column Layout with Center Divider */}
            <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 overflow-hidden">
              {/* Left Column: Non-Selected (Available) Employees */}
              <div className="flex flex-col min-w-0 flex-1 overflow-hidden">
                {/* Search Bar at Top (Box in drawing) */}
                <div className="relative mb-3">
                  <Icon
                    name="search"
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                  />
                  <input
                    type="text"
                    placeholder="Search non-selected employees..."
                    value={searchNonSelectedEmployees}
                    onChange={(e) => setSearchNonSelectedEmployees(e.target.value)}
                    className="w-full h-10 bg-surface-container-low border border-outline-variant/40 rounded-xl pl-9 pr-8 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary focus:bg-white transition-all"
                  />
                  {searchNonSelectedEmployees && (
                    <button
                      type="button"
                      onClick={() => setSearchNonSelectedEmployees("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer p-1"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>

                {/* Left Subheader with count & Select All */}
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-variant/15 text-xs">
                  <span className="font-semibold text-on-surface-variant">
                    Non-Selected Employees ({nonSelectedEmployeesList.length})
                  </span>
                  {nonSelectedEmployeesList.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAssignAllEmployees}
                      className="font-bold text-primary hover:underline cursor-pointer"
                    >
                      Select All ({nonSelectedEmployeesList.length})
                    </button>
                  )}
                </div>

                {/* Left List Container */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[380px] custom-scrollbar">
                  {filteredNonSelected.length === 0 ? (
                    <div className="py-12 px-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-surface-container mx-auto flex items-center justify-center text-on-surface-variant mb-2">
                        <Icon name={searchNonSelectedEmployees ? "search" : "check"} size={20} />
                      </div>
                      <p className="text-xs font-semibold text-on-surface">
                        {searchNonSelectedEmployees
                          ? "No matching employees found"
                          : "All employees selected"}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {searchNonSelectedEmployees
                          ? "Try a different search keyword."
                          : "Every employee currently has access granted."}
                      </p>
                    </div>
                  ) : (
                    filteredNonSelected.map((emp) => (
                      <div
                        key={emp._id}
                        onClick={() => handleAssignEmployee(emp._id)}
                        className="p-2.5 rounded-xl border border-outline-variant/20 bg-white hover:border-primary/40 hover:bg-primary/5 transition-all flex items-center gap-3 cursor-pointer group shadow-2xs"
                      >
                        {/* Square checkbox on the LEFT (as in drawing) */}
                        <div className="w-5 h-5 rounded-md border-2 border-outline-variant/50 bg-white group-hover:border-primary group-hover:bg-primary/10 flex items-center justify-center transition-all flex-shrink-0">
                          <Icon name="add" size={13} className="text-transparent group-hover:text-primary transition-colors" />
                        </div>

                        {/* Avatar */}
                        {emp.photo ? (
                          <img
                            src={getFileURL(emp.photo)}
                            alt={emp.name}
                            className="w-8 h-8 rounded-full object-cover border border-outline-variant/30 flex-shrink-0"
                            onError={(e) => {
                              e.target.style.display = "none";
                              if (e.target.nextSibling) {
                                e.target.nextSibling.style.display = "flex";
                              }
                            }}
                          />
                        ) : null}
                        <div
                          className="w-8 h-8 rounded-full bg-surface-container text-on-surface-variant font-bold text-xs flex items-center justify-center flex-shrink-0"
                          style={{ display: emp.photo ? "none" : "flex" }}
                        >
                          {emp.name?.charAt(0)?.toUpperCase() || "E"}
                        </div>

                        {/* Text lines */}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-on-surface group-hover:text-primary transition-colors truncate">
                            {emp.name}
                          </div>
                          <div className="text-[11px] text-on-surface-variant/70 truncate flex items-center gap-1.5 mt-0.5">
                            {emp.position && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-surface-container text-on-surface-variant font-medium">
                                {emp.position}
                              </span>
                            )}
                            <span className="truncate">{emp.email}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right Column: Selected Employees (with Center Vertical Divider) */}
              <div className="flex flex-col min-w-0 flex-1 overflow-hidden md:border-l md:border-outline-variant/20 md:pl-6 border-t border-outline-variant/20 pt-4 md:border-t-0 md:pt-0">
                {/* Right Top Header matching Search Bar height */}
                <div className="h-10 flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-on-surface uppercase tracking-wider">
                      Selected Employees
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary text-white">
                      {selectedEmployeesList.length}
                    </span>
                  </div>

                  {assignedEmployeeIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUnassignAllEmployees}
                      className="text-xs font-semibold text-error hover:underline cursor-pointer"
                    >
                      Deselect All
                    </button>
                  )}
                </div>

                {/* Subheader info or search for selected */}
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-variant/15 text-xs">
                  <span className="text-on-surface-variant">
                    {assignedEmployeeIds.length} {assignedEmployeeIds.length === 1 ? "employee has" : "employees have"} access
                  </span>
                  {selectedEmployeesList.length > 3 && (
                    <div className="relative w-36">
                      <input
                        type="text"
                        placeholder="Filter selected..."
                        value={searchSelectedEmployees}
                        onChange={(e) => setSearchSelectedEmployees(e.target.value)}
                        className="w-full h-6 bg-surface-container-low border border-outline-variant/30 rounded-md px-2 text-[11px] text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  )}
                </div>

                {/* Right List Container */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[380px] custom-scrollbar">
                  {filteredSelected.length === 0 ? (
                    <div className="py-12 px-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-surface-container mx-auto flex items-center justify-center text-on-surface-variant mb-2">
                        <Icon name={searchSelectedEmployees ? "search" : "person"} size={20} />
                      </div>
                      <p className="text-xs font-semibold text-on-surface">
                        {searchSelectedEmployees
                          ? "No matching employees found"
                          : "No employees selected"}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {searchSelectedEmployees
                          ? "Try a different search keyword."
                          : "Select employees from the left column to grant them access."}
                      </p>
                    </div>
                  ) : (
                    filteredSelected.map((emp) => (
                      <div
                        key={emp._id}
                        className="p-2.5 rounded-xl border border-primary/20 bg-primary/[0.02] hover:border-error/30 hover:bg-error/[0.02] transition-all flex items-center justify-between gap-3 group shadow-2xs"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Bullet / Dot on the LEFT (as in drawing) */}
                          <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mx-0.5" />

                          {/* Avatar */}
                          {emp.photo ? (
                            <img
                              src={getFileURL(emp.photo)}
                              alt={emp.name}
                              className="w-8 h-8 rounded-full object-cover border-2 border-primary/40 flex-shrink-0"
                              onError={(e) => {
                                e.target.style.display = "none";
                                if (e.target.nextSibling) {
                                  e.target.nextSibling.style.display = "flex";
                                }
                              }}
                            />
                          ) : null}
                          <div
                            className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center flex-shrink-0 border border-primary/30"
                            style={{ display: emp.photo ? "none" : "flex" }}
                          >
                            {emp.name?.charAt(0)?.toUpperCase() || "E"}
                          </div>

                          {/* Text lines */}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-on-surface truncate flex items-center gap-1.5">
                              <span>{emp.name}</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-primary/15 text-primary font-bold">
                                Granted
                              </span>
                            </div>
                            <div className="text-[11px] text-on-surface-variant/70 truncate flex items-center gap-1.5 mt-0.5">
                              {emp.position && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-surface-container text-on-surface-variant font-medium">
                                  {emp.position}
                                </span>
                              )}
                              <span className="truncate">{emp.email}</span>
                            </div>
                          </div>
                        </div>

                        {/* Square remove button on the RIGHT (as in drawing) */}
                        <button
                          type="button"
                          onClick={() => handleUnassignEmployee(emp._id)}
                          className="w-7 h-7 rounded-lg border border-outline-variant/30 bg-white hover:border-error/40 hover:bg-error hover:text-white text-on-surface-variant flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
                          title="Remove Access"
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-outline-variant/20 flex items-center justify-between bg-surface-container/30">
              <div className="text-xs text-on-surface-variant">
                <span className="font-bold text-primary">{assignedEmployeeIds.length}</span> of{" "}
                <span className="font-semibold text-on-surface">{employees.length}</span> employees selected
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCloseEmployeeModal}
                  disabled={isSavingEmployees}
                  className="px-4 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEmployeeAccess}
                  disabled={isSavingEmployees}
                  className="px-5 py-2 bg-primary text-white text-xs font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSavingEmployees && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Bulk Assign Modal */}
      {isBulkAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/40 backdrop-blur-xs">
          <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-outline-variant/30 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name="person_add" size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-on-surface">
                    Assign Employees to {selectedCredIds.length} {selectedCredIds.length === 1 ? "Credential" : "Credentials"}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Select employees to grant access across all {selectedCredIds.length} selected credentials.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeBulkAssignModal}
                className="w-8 h-8 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container flex items-center justify-center transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Assignment Mode Selector */}
            <div className="px-6 py-3 bg-surface-container/30 border-b border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs font-semibold text-on-surface">Assignment Mode:</div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-on-surface select-none">
                  <input
                    type="radio"
                    name="bulkAssignMode"
                    value="add"
                    checked={bulkAssignMode === "add"}
                    onChange={() => setBulkAssignMode("add")}
                    className="w-4 h-4 text-primary focus:ring-primary border-outline-variant cursor-pointer"
                  />
                  <span>
                    <strong>Add</strong> to existing assignments
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-on-surface select-none">
                  <input
                    type="radio"
                    name="bulkAssignMode"
                    value="replace"
                    checked={bulkAssignMode === "replace"}
                    onChange={() => setBulkAssignMode("replace")}
                    className="w-4 h-4 text-primary focus:ring-primary border-outline-variant cursor-pointer"
                  />
                  <span>
                    <strong>Replace</strong> all assignments
                  </span>
                </label>
              </div>
            </div>

            {/* Modal Body: Dual Column Employee Selector */}
            <div className="p-6 overflow-y-auto flex-1 flex flex-col md:flex-row gap-6 min-h-0">
              {/* Left Column: Non-Selected Employees */}
              <div className="flex flex-col min-w-0 flex-1 overflow-hidden">
                <div className="relative mb-3">
                  <Icon
                    name="search"
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                  />
                  <input
                    type="text"
                    placeholder="Search employees to add..."
                    value={searchBulkNonSelected}
                    onChange={(e) => setSearchBulkNonSelected(e.target.value)}
                    className="w-full h-10 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-9 pr-8 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  {searchBulkNonSelected && (
                    <button
                      type="button"
                      onClick={() => setSearchBulkNonSelected("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-variant/15 text-xs">
                  <span className="font-semibold text-on-surface-variant uppercase tracking-wider text-[11px]">
                    Available ({filteredBulkNonSelected.length})
                  </span>
                  {filteredBulkNonSelected.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkAssignAllEmployees}
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[360px] custom-scrollbar">
                  {filteredBulkNonSelected.length === 0 ? (
                    <div className="py-12 px-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-surface-container mx-auto flex items-center justify-center text-on-surface-variant mb-2">
                        <Icon name={searchBulkNonSelected ? "search" : "check"} size={20} />
                      </div>
                      <p className="text-xs font-semibold text-on-surface">
                        {searchBulkNonSelected
                          ? "No matching employees found"
                          : "All employees selected"}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {searchBulkNonSelected
                          ? "Try a different search keyword."
                          : "Every active employee is currently selected in the list."}
                      </p>
                    </div>
                  ) : (
                    filteredBulkNonSelected.map((emp) => (
                      <div
                        key={emp._id}
                        onClick={() => handleBulkAssignEmployee(emp._id)}
                        className="p-2.5 rounded-xl border border-outline-variant/20 bg-white hover:border-primary/40 hover:bg-primary/5 transition-all flex items-center gap-3 cursor-pointer group shadow-2xs"
                      >
                        <div className="w-5 h-5 rounded-md border-2 border-outline-variant/50 bg-white group-hover:border-primary group-hover:bg-primary/10 flex items-center justify-center transition-all flex-shrink-0">
                          <Icon name="add" size={13} className="text-transparent group-hover:text-primary transition-colors" />
                        </div>

                        {emp.photo ? (
                          <img
                            src={getFileURL(emp.photo)}
                            alt={emp.name}
                            className="w-8 h-8 rounded-full object-cover border border-outline-variant/30 flex-shrink-0"
                            onError={(e) => {
                              e.target.style.display = "none";
                              if (e.target.nextSibling) {
                                e.target.nextSibling.style.display = "flex";
                              }
                            }}
                          />
                        ) : null}
                        <div
                          className="w-8 h-8 rounded-full bg-surface-container text-on-surface-variant font-bold text-xs flex items-center justify-center flex-shrink-0"
                          style={{ display: emp.photo ? "none" : "flex" }}
                        >
                          {emp.name?.charAt(0)?.toUpperCase() || "E"}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-on-surface group-hover:text-primary transition-colors truncate">
                            {emp.name}
                          </div>
                          <div className="text-[11px] text-on-surface-variant/70 truncate flex items-center gap-1.5 mt-0.5">
                            {emp.position && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-surface-container text-on-surface-variant font-medium">
                                {emp.position}
                              </span>
                            )}
                            <span className="truncate">{emp.email}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right Column: Selected Employees */}
              <div className="flex flex-col min-w-0 flex-1 overflow-hidden md:border-l md:border-outline-variant/20 md:pl-6 border-t border-outline-variant/20 pt-4 md:border-t-0 md:pt-0">
                <div className="h-10 flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-on-surface uppercase tracking-wider">
                      Selected to Assign
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary text-white">
                      {bulkSelectedEmployeesList.length}
                    </span>
                  </div>

                  {bulkAssignedEmployeeIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkUnassignAllEmployees}
                      className="text-xs font-semibold text-error hover:underline cursor-pointer"
                    >
                      Deselect All
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-variant/15 text-xs">
                  <span className="text-on-surface-variant">
                    {bulkAssignedEmployeeIds.length} {bulkAssignedEmployeeIds.length === 1 ? "employee" : "employees"} selected
                  </span>
                  {bulkSelectedEmployeesList.length > 3 && (
                    <div className="relative w-36">
                      <input
                        type="text"
                        placeholder="Filter selected..."
                        value={searchBulkSelected}
                        onChange={(e) => setSearchBulkSelected(e.target.value)}
                        className="w-full h-6 bg-surface-container-low border border-outline-variant/30 rounded-md px-2 text-[11px] text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[360px] custom-scrollbar">
                  {filteredBulkSelected.length === 0 ? (
                    <div className="py-12 px-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-surface-container mx-auto flex items-center justify-center text-on-surface-variant mb-2">
                        <Icon name={searchBulkSelected ? "search" : "person"} size={20} />
                      </div>
                      <p className="text-xs font-semibold text-on-surface">
                        {searchBulkSelected
                          ? "No matching employees found"
                          : "No employees selected yet"}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {searchBulkSelected
                          ? "Try a different search keyword."
                          : "Select employees from the left column to assign them."}
                      </p>
                    </div>
                  ) : (
                    filteredBulkSelected.map((emp) => (
                      <div
                        key={emp._id}
                        className="p-2.5 rounded-xl border border-primary/20 bg-primary/[0.02] hover:border-error/30 hover:bg-error/[0.02] transition-all flex items-center justify-between gap-3 group shadow-2xs"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mx-0.5" />

                          {emp.photo ? (
                            <img
                              src={getFileURL(emp.photo)}
                              alt={emp.name}
                              className="w-8 h-8 rounded-full object-cover border-2 border-primary/40 flex-shrink-0"
                              onError={(e) => {
                                e.target.style.display = "none";
                                if (e.target.nextSibling) {
                                  e.target.nextSibling.style.display = "flex";
                                }
                              }}
                            />
                          ) : null}
                          <div
                            className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center flex-shrink-0 border border-primary/30"
                            style={{ display: emp.photo ? "none" : "flex" }}
                          >
                            {emp.name?.charAt(0)?.toUpperCase() || "E"}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-on-surface truncate flex items-center gap-1.5">
                              <span>{emp.name}</span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-primary/15 text-primary font-bold">
                                Selected
                              </span>
                            </div>
                            <div className="text-[11px] text-on-surface-variant/70 truncate flex items-center gap-1.5 mt-0.5">
                              {emp.position && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-surface-container text-on-surface-variant font-medium">
                                  {emp.position}
                                </span>
                              )}
                              <span className="truncate">{emp.email}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleBulkUnassignEmployee(emp._id)}
                          className="w-7 h-7 rounded-lg border border-outline-variant/30 bg-white hover:border-error/40 hover:bg-error hover:text-white text-on-surface-variant flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
                          title="Remove from selection"
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-outline-variant/20 flex items-center justify-between bg-surface-container/30">
              <div className="text-xs text-on-surface-variant">
                Will apply to <span className="font-bold text-primary">{selectedCredIds.length}</span> credentials (
                <span className="font-semibold text-on-surface">
                  {bulkAssignMode === "add" ? "Add to existing" : "Replace existing"}
                </span>
                )
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={closeBulkAssignModal}
                  disabled={isBulkSaving}
                  className="px-4 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveBulkAssign}
                  disabled={isBulkSaving}
                  className="px-5 py-2 bg-primary text-white text-xs font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isBulkSaving && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  Apply to {selectedCredIds.length} Credentials
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Credentials;
