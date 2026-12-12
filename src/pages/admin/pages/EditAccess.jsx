import Icon from '../../../components/Icon';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useToast } from "../../../context/ToastContext";

import { getEditAccesses, updateEditAccess } from "../../../api/editAccessService";

const EditAccess = () => {
  const toast = useToast();
  const [accessList, setAccessList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchEditAccesses();
  }, []);

  const fetchEditAccesses = async () => {
    try {
      setIsLoading(true);
      const res = await getEditAccesses();
      if (res.success) {
        const mapped = res.editAccesses.map(h => ({
          id: h._id,
          name: h.name,
          canAdd: h.canAdd ?? false,
          canEdit: h.canEdit ?? false,
        }));
        setAccessList(mapped);
      }
    } catch (error) {
      console.error("fetchEditAccesses error:", error);
      toast.error("Failed to load edit accesses");
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle = async (id, field) => {
    const item = accessList.find(i => i.id === id);
    if (!item) return;

    const newValue = !item[field];
    const updatePayload = { [field]: newValue };

    // Optimistic update
    setAccessList(prev =>
      prev.map(i => i.id === id ? { ...i, [field]: newValue } : i)
    );

    try {
      const res = await updateEditAccess(id, updatePayload);
      if (res.success) {
        const label = field === "canAdd" ? "Add Access" : "Edit Access";
        toast.success(
          `${item.name} — ${label} ${newValue ? "enabled" : "disabled"} for employees`
        );
      } else {
        // Revert on failure
        setAccessList(prev =>
          prev.map(i => i.id === id ? { ...i, [field]: !newValue } : i)
        );
        toast.error("Failed to update access");
      }
    } catch (error) {
      // Revert on error
      setAccessList(prev =>
        prev.map(i => i.id === id ? { ...i, [field]: !newValue } : i)
      );
      console.error("Update edit access error:", error);
      toast.error(error.response?.data?.message || "Failed to update edit access");
    }
  };

  const Toggle = ({ checked, onChange, label }) => (
    <div className="flex flex-col items-center gap-1.5">
      <span className={`text-[10px] font-bold uppercase tracking-wider ${checked ? "text-primary" : "text-on-surface-variant/50"}`}>
        {label}
      </span>
      <button
        type="button"
        onClick={onChange}
        title={`${checked ? "Disable" : "Enable"} ${label}`}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary/50 ${
          checked ? "bg-primary" : "bg-[#cbd5e1]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
      <span className={`text-[10px] font-semibold ${checked ? "text-emerald-600" : "text-on-surface-variant/40"}`}>
        {checked ? "Enabled" : "Disabled"}
      </span>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">Employee Edit Access</h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            Configure <strong>Add</strong> and <strong>Edit</strong> permissions for employees on Module, Sub-Module, and Task.
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3.5 px-6 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                  S.No.
                </th>
                <th className="py-3.5 px-6 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Access Name
                </th>
                <th className="py-3.5 px-6 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[160px]">
                  Add Access
                </th>
                <th className="py-3.5 px-6 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[160px]">
                  Edit Access
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={4}
                  message="Loading access permissions..."
                  subMessage="Fetching module, submodule and task permission controls."
                  icon="admin_panel_settings"
                />
              ) : accessList.length > 0 ? (
                accessList.map((item, index) => (
                  <tr
                    key={item.id}
                    className="hover:bg-surface-container-lowest/50 transition-colors"
                  >
                    <td className="py-5 px-6 text-sm font-semibold text-on-surface-variant">
                      {index + 1}
                    </td>
                    <td className="py-5 px-6">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${item.canAdd || item.canEdit ? "bg-emerald-500" : "bg-surface-container-high border border-outline-variant/40"}`} />
                        <span className="text-sm font-bold text-on-surface">{item.name}</span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant/60 mt-0.5 pl-4">
                        {item.canAdd && item.canEdit
                          ? "Full access enabled"
                          : item.canAdd
                          ? "Add only"
                          : item.canEdit
                          ? "Edit only"
                          : "No access"}
                      </p>
                    </td>

                    {/* Add Access Toggle */}
                    <td className="py-5 px-6 text-center">
                      <Toggle
                        checked={item.canAdd}
                        onChange={() => handleToggle(item.id, "canAdd")}
                        label="Add"
                      />
                    </td>

                    {/* Edit Access Toggle */}
                    <td className="py-5 px-6 text-center">
                      <Toggle
                        checked={item.canEdit}
                        onChange={() => handleToggle(item.id, "canEdit")}
                        label="Edit"
                      />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No configuration found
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

export default EditAccess;
