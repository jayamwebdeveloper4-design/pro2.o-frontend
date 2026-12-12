import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useToast } from "../../../context/ToastContext";

import { useConfirmation } from "../../../context/ConfirmationContext";

import {
  getSubadmins,
  addSubadmin,
  updateSubadmin,
  deleteSubadmin
} from "../../../api/subadminService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

const AVAILABLE_MODULES = [
  { id: "employees", name: "Employees", allowView: true, allowEdit: true, allowDelete: true },
  { id: "timeLog", name: "Time Log", allowView: true, allowEdit: true, allowDelete: true },
  { id: "attendance", name: "Attendance", allowView: true, allowEdit: false, allowDelete: false },
  { id: "leaveRequests", name: "Leave Request", allowView: true, allowEdit: true, allowDelete: false },
  { id: "employeeRequests", name: "Message", allowView: true, allowEdit: true, allowDelete: true },
  { id: "roles", name: "Roles", allowView: true, allowEdit: true, allowDelete: true },
  { id: "clients", name: "Client List", allowView: true, allowEdit: true, allowDelete: true },
  { id: "updatedLink", name: "Updated Link", allowView: true, allowEdit: true, allowDelete: true },
  { id: "projects", name: "Projects", allowView: true, allowEdit: true, allowDelete: true },
  { id: "projectTypes", name: "Project Type", allowView: true, allowEdit: true, allowDelete: true },
  { id: "module", name: "Module", allowView: true, allowEdit: true, allowDelete: true },
  { id: "taskTemplates", name: "Task Templates", allowView: true, allowEdit: true, allowDelete: true },
  { id: "techStack", name: "Tech Stack", allowView: true, allowEdit: true, allowDelete: true },
  { id: "todo", name: "To-do List", allowView: true, allowEdit: true, allowDelete: true },
  { id: "holidayList", name: "Holiday List", allowView: true, allowEdit: true, allowDelete: true },
  { id: "allowedIps", name: "Allowed IPs", allowView: true, allowEdit: true, allowDelete: true },
];

const Subadmins = () => {
  const toast = useToast();
  const confirm = useConfirmation();

  const [subadmins, setSubadmins] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const { isSubmitting, guard } = useSubmitGuard();
  
  // Set default initial permissions object
  const createEmptyPermissions = () => {
    const perms = {};
    AVAILABLE_MODULES.forEach((m) => {
      perms[m.id] = { view: false, edit: false, delete: false };
    });
    return perms;
  };

  const [permissions, setPermissions] = useState(createEmptyPermissions());

  useEffect(() => {
    fetchSubadminsList();
  }, []);

  const fetchSubadminsList = async () => {
    try {
      setIsLoading(true);
      const res = await getSubadmins();
      if (res.success) {
        setSubadmins(res.subadmins || []);
      }
    } catch (error) {
      console.error("fetchSubadminsList error:", error);
      toast.error("Failed to load subadmins");
    } finally {
      setIsLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    setName("");
    setEmail("");
    setPermissions(createEmptyPermissions());
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setName(item.name || "");
    setEmail(item.email);
    const mergedPerms = createEmptyPermissions();
    AVAILABLE_MODULES.forEach((m) => {
      if (item.permissions && item.permissions[m.id]) {
        mergedPerms[m.id] = {
          view: !!item.permissions[m.id].view,
          edit: m.allowEdit !== false ? !!item.permissions[m.id].edit : false,
          delete: m.allowDelete !== false ? !!item.permissions[m.id].delete : false,
        };
      } else if (item.permissions && item.permissions.leaveRequest && m.id === "leaveRequests") {
        mergedPerms[m.id] = {
          view: !!item.permissions.leaveRequest.view,
          edit: !!item.permissions.leaveRequest.edit,
          delete: false,
        };
      } else if (item.permissions && item.permissions.employees && (m.id === "timeLog" || m.id === "attendance" || m.id === "leaveRequests")) {
        mergedPerms[m.id] = {
          view: !!item.permissions.employees.view,
          edit: m.allowEdit !== false ? !!item.permissions.employees.edit : false,
          delete: m.allowDelete !== false ? !!item.permissions.employees.delete : false,
        };
      }
    });
    setPermissions(mergedPerms);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
    setName("");
    setEmail("");
    setPermissions(createEmptyPermissions());
  };

  const handlePermissionChange = (moduleId, field) => {
    const modConfig = AVAILABLE_MODULES.find((m) => m.id === moduleId);
    if (!modConfig) return;
    if (field === "edit" && modConfig.allowEdit === false) return;
    if (field === "delete" && modConfig.allowDelete === false) return;

    setPermissions((prev) => {
      const updatedModule = { ...(prev[moduleId] || { view: false, edit: false, delete: false }) };
      updatedModule[field] = !updatedModule[field];

      if ((field === "edit" || field === "delete") && updatedModule[field]) {
        updatedModule.view = true;
      }
      if (field === "view" && !updatedModule.view) {
        updatedModule.edit = false;
        updatedModule.delete = false;
      }

      return {
        ...prev,
        [moduleId]: updatedModule,
      };
    });
  };

  const handleSelectAll = (field, checkAll) => {
    setPermissions((prev) => {
      const updated = { ...prev };
      AVAILABLE_MODULES.forEach((m) => {
        if (field === "edit" && m.allowEdit === false) return;
        if (field === "delete" && m.allowDelete === false) return;

        updated[m.id] = { ...(updated[m.id] || { view: false, edit: false, delete: false }) };
        updated[m.id][field] = checkAll;

        if (checkAll && (field === "edit" || field === "delete")) {
          updated[m.id].view = true;
        }
        if (!checkAll && field === "view") {
          updated[m.id].edit = false;
          updated[m.id].delete = false;
        }
      });
      return updated;
    });
  };

  const handleSubmit = guard(async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter subadmin name");
      return;
    }
    if (!email.trim()) {
      toast.error("Please enter a valid email");
      return;
    }

    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        permissions
      };

      if (editingItem) {
        const res = await updateSubadmin(editingItem.id, payload);
        if (res.success) {
          setSubadmins((prev) =>
            prev.map((item) =>
              item.id === editingItem.id ? res.subadmin : item
            )
          );
          toast.success("Subadmin updated successfully");
          closeModal();
        }
      } else {
        const res = await addSubadmin(payload);
        if (res.success) {
          setSubadmins((prev) => [res.subadmin, ...prev]);
          toast.success("Subadmin created successfully");
          closeModal();
        }
      }
    } catch (error) {
      console.error("Save subadmin error:", error);
      toast.error(error.response?.data?.message || "Failed to save subadmin");
    }
  });

  const handleDelete = (id) => {
    const item = subadmins.find((c) => c.id === id);
    confirm({
      title: "Delete Subadmin",
      message: `Are you sure you want to delete subadmin "${item?.name || item?.email || "this record"}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteSubadmin(id);
          if (res.success) {
            setSubadmins((prev) => prev.filter((item) => item.id !== id));
            toast.success("Subadmin deleted successfully");
          }
        } catch (error) {
          console.error("Delete subadmin error:", error);
          toast.error(error.response?.data?.message || "Failed to delete subadmin");
        }
      },
    });
  };

  const filteredSubadmins = subadmins.filter((sub) =>
    (sub.name && sub.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (sub.email && sub.email.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Subadmins & Permissions</h2>
            <FrequentlyAccessedStar
              name="Subadmin"
              path="/admin/subadmins"
              icon="admin_panel_settings"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Create subadmins with name and email. Grant view, edit, or delete access per module.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
        >
          <Icon name="admin_panel_settings" size={18} />
          Create Subadmin
        </button>
      </div>

      {/* Toolbar - Search */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        <div className="relative w-full md:w-[350px] lg:w-[420px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/70" />
          <input
            type="text"
            placeholder="Search subadmin by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-10 py-2 border border-[#cbd5e1] rounded-lg text-body-md text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[750px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px] text-center">
                  S.No.
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Subadmin Name
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Subadmin Email
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Permissions Summary
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={5}
                  message="Loading subadmins..."
                  subMessage="Retrieving subadmin accounts and role privileges."
                  icon="admin_panel_settings"
                />
              ) : filteredSubadmins.length > 0 ? (
                filteredSubadmins.map((sub, index) => {
                  const allowedModules = AVAILABLE_MODULES.filter(
                    (m) => sub.permissions[m.id]?.view
                  );

                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-surface-container-lowest/50 transition-colors"
                    >
                      <td className="py-4 px-4 text-sm font-semibold text-on-surface-variant text-center w-[70px]">
                        {index + 1}
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                            {(sub.name || "S").charAt(0).toUpperCase()}
                          </div>
                          <span className="font-semibold text-on-surface text-sm">{sub.name || "Subadmin"}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <Icon name="alternate_email" size={18} className="text-on-surface-variant/70" />
                          <span className="font-medium text-on-surface text-sm">{sub.email}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        {allowedModules.length === 0 ? (
                          <span className="text-xs text-error font-semibold bg-error/10 px-2 py-0.5 rounded">
                            No Access
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 max-w-[550px]">
                            {allowedModules.map((m) => {
                              const p = sub.permissions[m.id];
                              let badgeText = "View";
                              if (p.delete) {
                                badgeText = "Full Access";
                              } else if (p.edit) {
                                badgeText = "View & Edit";
                              }
                              return (
                                <span
                                  key={m.id}
                                  className="text-[11px] font-bold bg-[#f1f5f9] text-[#475569] border border-[#e2e8f0] px-2 py-0.5 rounded-full flex items-center gap-1"
                                >
                                  {m.name}: <span className="text-primary">{badgeText}</span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4 text-center w-[120px]">
                        <div className="flex justify-center gap-1">
                          <button
                            onClick={() => openEditModal(sub)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Edit Permissions"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                          <button
                            onClick={() => handleDelete(sub.id)}
                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Delete"
                          >
                            <Icon name="delete" size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="5"
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No subadmins found. Click "Create Subadmin" to add one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pop-up modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeModal} />

          <div className="bg-white rounded-lg shadow-xl w-full max-w-[800px] max-h-[90vh] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="admin_panel_settings" size={22} className="text-primary" />
                {editingItem ? "Edit Subadmin Permissions" : "Create New Subadmin"}
              </h3>
              <button
                onClick={closeModal}
                className="p-1 rounded-full hover:bg-surface-container text-on-surface-variant/80 hover:text-on-surface transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Content */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Name & Email fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Name field */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    Subadmin Name <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <Icon name="person" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/70" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. John Doe"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 border border-[#cbd5e1] rounded-lg text-body-md text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all font-medium"
                    />
                  </div>
                </div>

                {/* Email field */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    Subadmin Email <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <Icon name="alternate_email" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/70" />
                    <input
                      type="email"
                      required
                      placeholder="e.g. subadmin@jayamwebsolutions.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 border border-[#cbd5e1] rounded-lg text-body-md text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all font-medium"
                    />
                  </div>
                  <p className="text-[11px] text-on-surface-variant/60 pl-1">
                    Subadmin will receive OTP to login using this email.
                  </p>
                </div>
              </div>

              {/* Permissions Matrix */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    Permissions Matrix
                  </h4>
                  <div className="flex gap-4 text-[11px] font-bold text-[#475569]">
                    <button
                      type="button"
                      onClick={() => handleSelectAll("view", true)}
                      className="hover:text-primary transition-colors cursor-pointer"
                    >
                      Select All View
                    </button>
                    <span className="text-[#cbd5e1]">|</span>
                    <button
                      type="button"
                      onClick={() => handleSelectAll("edit", true)}
                      className="hover:text-primary transition-colors cursor-pointer"
                    >
                      Select All Edit
                    </button>
                    <span className="text-[#cbd5e1]">|</span>
                    <button
                      type="button"
                      onClick={() => handleSelectAll("view", false)}
                      className="hover:text-error transition-colors cursor-pointer"
                    >
                      Reset All
                    </button>
                  </div>
                </div>

                <div className="border border-outline-variant/30 rounded-lg overflow-hidden bg-[#f8fafc]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-outline-variant/20">
                        <th className="py-2.5 px-4 text-xs font-bold text-[#334155] uppercase tracking-wider">
                          Module / Menu Item
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-[#334155] uppercase tracking-wider text-center w-[100px]">
                          View
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-[#334155] uppercase tracking-wider text-center w-[120px]">
                          Add / Edit
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-[#334155] uppercase tracking-wider text-center w-[100px]">
                          Delete
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20 bg-white">
                      {AVAILABLE_MODULES.map((m) => {
                        const allowEdit = m.allowEdit !== false;
                        const allowDelete = m.allowDelete !== false;

                        return (
                          <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-3 px-4">
                              <span className="text-sm font-bold text-[#1e293b]">{m.name}</span>
                            </td>
                            {/* View Checkbox */}
                            <td className="py-3 px-4 text-center">
                              <label className="inline-flex items-center justify-center p-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={!!permissions[m.id]?.view}
                                  onChange={() => handlePermissionChange(m.id, "view")}
                                  className="w-4.5 h-4.5 rounded border-slate-300 text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                                />
                              </label>
                            </td>
                            {/* Add / Edit Checkbox */}
                            <td className="py-3 px-4 text-center">
                              {allowEdit ? (
                                <label className="inline-flex items-center justify-center p-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={!!permissions[m.id]?.edit}
                                    onChange={() => handlePermissionChange(m.id, "edit")}
                                    className="w-4.5 h-4.5 rounded border-slate-300 text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                                  />
                                </label>
                              ) : (
                                <label className="inline-flex items-center justify-center p-1 opacity-25 cursor-not-allowed" title="Not Applicable">
                                  <input
                                    type="checkbox"
                                    disabled
                                    checked={false}
                                    className="w-4.5 h-4.5 rounded border-slate-300 bg-slate-100 cursor-not-allowed text-slate-300"
                                  />
                                </label>
                              )}
                            </td>
                            {/* Delete Checkbox */}
                            <td className="py-3 px-4 text-center">
                              {allowDelete ? (
                                <label className="inline-flex items-center justify-center p-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={!!permissions[m.id]?.delete}
                                    onChange={() => handlePermissionChange(m.id, "delete")}
                                    className="w-4.5 h-4.5 rounded border-slate-300 text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                                  />
                                </label>
                              ) : (
                                <label className="inline-flex items-center justify-center p-1 opacity-25 cursor-not-allowed" title="Not Applicable">
                                  <input
                                    type="checkbox"
                                    disabled
                                    checked={false}
                                    className="w-4.5 h-4.5 rounded border-slate-300 bg-slate-100 cursor-not-allowed text-slate-300"
                                  />
                                </label>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2 border border-[#cbd5e1] hover:bg-surface-container rounded-lg text-label-md font-bold text-on-surface-variant transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:bg-primary/95 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Icon name="sync" size={18} className="animate-spin" />
                      <span>{editingItem ? "Saving Changes..." : "Creating Subadmin..."}</span>
                    </>
                  ) : (
                    <span>{editingItem ? "Save Changes" : "Create Subadmin"}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Subadmins;
