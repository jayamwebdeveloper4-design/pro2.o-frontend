import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import { TableLoader } from "../../../components/Loader";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useToast } from "../../../context/ToastContext";
import { useConfirmation } from "../../../context/ConfirmationContext";
import {
  getAllowedIPs,
  createAllowedIP,
  updateAllowedIP,
  deleteAllowedIP,
  approvePendingIP,
  rejectPendingIP,
} from "../../../api/ipService";
import chatWebSocketService from "../../../api/chatWebSocketService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

const AllowedIPs = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);

  const canEdit = user?.role === 'admin' || !!user?.permissions?.allowedIps?.edit;
  const canDelete = user?.role === 'admin' || !!user?.permissions?.allowedIps?.delete;

  const [ipList, setIpList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Tab State: 'today' | 'history'
  const [activeTab, setActiveTab] = useState("today");

  // History Filter State: 'all' | 'yesterday' | 'week' | 'custom'
  const [historyFilter, setHistoryFilter] = useState("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    ipAddress: "",
    name: "",
  });
  const { isSubmitting, guard } = useSubmitGuard();
  const { isSubmitting: isActioning, guard: guardAction } = useSubmitGuard();

  useEffect(() => {
    document.title = "Allowed IPs | Project Management";
    fetchIPsList(true);

    let debounceTimer = null;
    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (event?.type === 'allowed_ips_changed') {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          fetchIPsList(false);
        }, 350);
      }
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, []);

  const fetchIPsList = async (showLoading = true) => {
    try {
      if (showLoading) setIsLoading(true);
      const res = await getAllowedIPs();
      if (res.success) {
        setIpList(res.ips || []);
      }
    } catch (error) {
      console.error("fetchIPsList error:", error);
      toast.error("Failed to load allowed IP records");
    } finally {
      if (showLoading) setIsLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({ ipAddress: "", name: "" });
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({ ipAddress: item.ipAddress || "", name: item.name || "" });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
    setFormData({ ipAddress: "", name: "" });
  };

  const handleSubmit = guard(async (e) => {
    e.preventDefault();
    const cleanIp = formData.ipAddress.trim();
    const cleanName = formData.name.trim();

    if (!cleanIp || !cleanName) {
      toast.error("Please fill in all required fields");
      return;
    }

    try {
      if (editingItem) {
        const res = await updateAllowedIP(editingItem._id, {
          ipAddress: cleanIp,
          name: cleanName,
        });
        if (res.success) {
          toast.success("IP address updated successfully");
          fetchIPsList();
          closeModal();
        }
      } else {
        const res = await createAllowedIP({
          ipAddress: cleanIp,
          name: cleanName,
        });
        if (res.success) {
          toast.success("IP address added successfully");
          fetchIPsList();
          closeModal();
        }
      }
    } catch (error) {
      console.error("Save IP error:", error);
      toast.error(error.response?.data?.message || "Failed to save IP address");
    }
  });

  const handleApprove = guardAction(async (item) => {
    try {
      const displayName = item.employeeName ? `Employee: ${item.employeeName}` : item.name;
      const res = await approvePendingIP(item._id, { name: displayName });
      if (res.success) {
        toast.success(`IP Address "${item.ipAddress}" approved successfully!`);
        fetchIPsList();
      }
    } catch (error) {
      console.error("Approve IP error:", error);
      toast.error(error.response?.data?.message || "Failed to approve IP");
    }
  });

  const handleReject = guardAction(async (item) => {
    try {
      const res = await rejectPendingIP(item._id);
      if (res.success) {
        toast.success(`IP Address "${item.ipAddress}" request rejected.`);
        fetchIPsList();
      }
    } catch (error) {
      console.error("Reject IP error:", error);
      toast.error(error.response?.data?.message || "Failed to reject IP");
    }
  });

  const handleDelete = (item) => {
    confirm({
      title: "Delete Allowed IP",
      message: `Are you sure you want to delete the IP address "${item.ipAddress}" (${item.name})? This will permanently remove access for this IP.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteAllowedIP(item._id);
          if (res.success) {
            setIpList((prev) => prev.filter((i) => i._id !== item._id));
            toast.success("IP address deleted successfully");
          }
        } catch (error) {
          console.error("Delete IP error:", error);
          toast.error(error.response?.data?.message || "Failed to delete IP address");
        }
      },
    });
  };

  const isToday = (dateStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    const now = new Date();
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  };

  const isYesterday = (dateStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return (
      d.getFullYear() === yesterday.getFullYear() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getDate() === yesterday.getDate()
    );
  };

  const isWithinLastDays = (dateStr, days) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    const now = new Date();
    const past = new Date();
    past.setDate(now.getDate() - days);
    past.setHours(0, 0, 0, 0);
    return d >= past && d <= now;
  };

  const isWithinCustomRange = (dateStr, startStr, endStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    if (startStr) {
      const s = new Date(startStr);
      s.setHours(0, 0, 0, 0);
      if (d < s) return false;
    }
    if (endStr) {
      const e = new Date(endStr);
      e.setHours(23, 59, 59, 999);
      if (d > e) return false;
    }
    return true;
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "N/A";
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    if (isToday(dateStr)) {
      return (
        <div>
          <span className="font-bold text-primary">Today</span>
          <span className="block text-[11px] text-on-surface-variant/70">{time}</span>
        </div>
      );
    }
    if (isYesterday(dateStr)) {
      return (
        <div>
          <span className="font-semibold text-on-surface">Yesterday</span>
          <span className="block text-[11px] text-on-surface-variant/70">{time}</span>
        </div>
      );
    }
    return (
      <div>
        <span>{`${day}-${month}-${year}`}</span>
        <span className="block text-[11px] text-on-surface-variant/70">{time}</span>
      </div>
    );
  };

  const todayCount = ipList.filter((item) => isToday(item.createdAt)).length;
  const historyCount = ipList.filter((item) => !isToday(item.createdAt)).length;

  const filteredIPList = ipList.filter((item) => {
    // 1. Tab & History Filter
    if (activeTab === "today") {
      if (!isToday(item.createdAt)) return false;
    } else if (activeTab === "history") {
      if (isToday(item.createdAt)) return false;

      if (historyFilter === "yesterday") {
        if (!isYesterday(item.createdAt)) return false;
      } else if (historyFilter === "week") {
        if (!isWithinLastDays(item.createdAt, 7)) return false;
      } else if (historyFilter === "custom") {
        if (!isWithinCustomRange(item.createdAt, customStartDate, customEndDate)) return false;
      }
    }

    // 2. Search query filter
    const search = searchTerm.trim().toLowerCase();
    if (search) {
      const matchesSearch =
        (item.ipAddress || "").toLowerCase().includes(search) ||
        (item.name || "").toLowerCase().includes(search) ||
        (item.employeeName || "").toLowerCase().includes(search) ||
        (item.employeeEmail || "").toLowerCase().includes(search);

      if (!matchesSearch) return false;
    }

    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Allowed IP List</h2>
            <FrequentlyAccessedStar
              name="Allowed IPs"
              path="/admin/allowed-ips"
              icon="security"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Manage Allowed IP Addresses and view network access logs.
          </p>
        </div>
        {canEdit && (
          <button
            onClick={openAddModal}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
          >
            <Icon name="add_circle" size={18} />
            Add Allowed IP
          </button>
        )}
      </div>

      {/* Search bar & Today / History Tab Switcher */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4">
        {/* Search bar */}
        <div className="relative w-full sm:w-[320px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
          <input
            type="text"
            placeholder="Search by IP Address or Name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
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

        {/* Today IP vs History IP Pill Switcher */}
        <div className="flex items-center p-1 bg-surface-container-low border border-outline-variant/30 rounded-xl self-start sm:self-auto shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("today")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "today"
                ? "bg-primary text-white shadow-sm"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container/50"
            }`}
          >
            <Icon name="calendar_today" size={15} />
            <span>Today IP</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === "today"
                  ? "bg-white/20 text-white"
                  : "bg-surface-container-high text-on-surface-variant"
              }`}
            >
              {todayCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === "history"
                ? "bg-primary text-white shadow-sm"
                : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container/50"
            }`}
          >
            <Icon name="history" size={15} />
            <span>History IP</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === "history"
                  ? "bg-white/20 text-white"
                  : "bg-surface-container-high text-on-surface-variant"
              }`}
            >
              {historyCount}
            </span>
          </button>
        </div>
      </div>

      {/* History Date Filter Bar (When on History IP tab) */}
      {activeTab === "history" && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-low/60 border border-outline-variant/30 rounded-xl px-4 py-2.5 animate-fade-in text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-on-surface-variant mr-1 flex items-center gap-1">
              <Icon name="filter_alt" size={14} />
              Filter History:
            </span>
            <button
              type="button"
              onClick={() => {
                setHistoryFilter("all");
                setCustomStartDate("");
                setCustomEndDate("");
              }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                historyFilter === "all"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white border border-outline-variant/30 text-on-surface-variant hover:text-on-surface"
              }`}
            >
              All History
            </button>
            <button
              type="button"
              onClick={() => {
                setHistoryFilter("yesterday");
                setCustomStartDate("");
                setCustomEndDate("");
              }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                historyFilter === "yesterday"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white border border-outline-variant/30 text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => {
                setHistoryFilter("week");
                setCustomStartDate("");
                setCustomEndDate("");
              }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                historyFilter === "week"
                  ? "bg-primary text-white shadow-xs"
                  : "bg-white border border-outline-variant/30 text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Last 7 Days
            </button>
          </div>

          {/* Custom Date Inputs */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white border border-outline-variant/30 rounded-lg px-2.5 py-1">
              <span className="text-on-surface-variant font-medium">From:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => {
                  setCustomStartDate(e.target.value);
                  setHistoryFilter("custom");
                }}
                className="text-xs text-on-surface bg-transparent focus:outline-none cursor-pointer"
              />
            </div>
            <div className="flex items-center gap-1.5 bg-white border border-outline-variant/30 rounded-lg px-2.5 py-1">
              <span className="text-on-surface-variant font-medium">To:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => {
                  setCustomEndDate(e.target.value);
                  setHistoryFilter("custom");
                }}
                className="text-xs text-on-surface bg-transparent focus:outline-none cursor-pointer"
              />
            </div>
            {(historyFilter !== "all" || customStartDate || customEndDate) && (
              <button
                type="button"
                onClick={() => {
                  setHistoryFilter("all");
                  setCustomStartDate("");
                  setCustomEndDate("");
                }}
                className="text-primary hover:underline font-bold px-2 py-1 cursor-pointer flex items-center gap-0.5"
              >
                <Icon name="refresh" size={14} />
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Allowed IP Table */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                  S.NO.
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  IP Address
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Name / Label
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Status
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Requested Date
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Request Details
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[150px]">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={7}
                  message="Loading allowed IPs..."
                  subMessage="Fetching network security whitelists and authorization statuses."
                  icon="security"
                />
              ) : filteredIPList.length > 0 ? (
                filteredIPList.map((item, index) => {
                  const isApproved = item.status === "approved";
                  const isPending = item.status === "pending";

                  return (
                    <tr
                      key={item._id}
                      className="hover:bg-surface-container-lowest/50 transition-colors"
                    >
                      <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[70px]">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-on-surface text-sm">
                        {item.ipAddress}
                      </td>
                      <td className="py-3 px-4 text-sm text-on-surface font-medium">
                        {item.employeeName ? `Employee: ${item.employeeName}` : (item.name || "N/A")}
                      </td>
                      <td className="py-3 px-4 text-sm">
                        {isApproved ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Allowed
                          </span>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                            Pending Approval
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            Rejected
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-on-surface-variant whitespace-nowrap">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant">
                        {item.employeeName ? (
                          <div>
                            {item.employeeId ? (
                              <a
                                href={`/admin/employees/${item.employeeId}`}
                                onClick={(e) => {
                                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                                  e.preventDefault();
                                  navigate(`/admin/employees/${item.employeeId}`);
                                }}
                                className="font-bold text-on-surface hover:text-primary hover:underline transition-colors cursor-pointer inline-block"
                                title={`View ${item.employeeName}'s profile`}
                              >
                                {item.employeeName}
                              </a>
                            ) : (
                              <span className="font-bold text-on-surface">{item.employeeName}</span>
                            )}
                            {item.employeeEmail && <span className="block text-on-surface-variant/70">{item.employeeEmail}</span>}
                          </div>
                        ) : (
                          <span>Added by {item.approvedBy || "Admin"}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center w-[180px]">
                        <div className="flex justify-center items-center gap-1">
                          {isPending && (
                            <>
                              <button
                                onClick={() => handleApprove(item)}
                                className="px-2 py-1 bg-primary text-white rounded text-xs font-bold hover:brightness-110 transition-all cursor-pointer flex items-center gap-1"
                                title="Approve & Allow IP"
                              >
                                <Icon name="check" size={14} />
                                Approve
                              </button>
                              <button
                                onClick={() => handleReject(item)}
                                className="px-2 py-1 bg-error/90 text-white rounded text-xs font-bold hover:bg-error transition-all cursor-pointer flex items-center gap-1"
                                title="Reject Request"
                              >
                                <Icon name="close" size={14} />
                                Reject
                              </button>
                            </>
                          )}
                          {canEdit && (
                            <button
                              onClick={() => openEditModal(item)}
                              className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Edit IP"
                            >
                              <Icon name="edit" size={18} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => handleDelete(item)}
                              className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Delete IP"
                            >
                              <Icon name="delete" size={18} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="7"
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    {activeTab === "today" ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Icon name="calendar_today" size={36} className="text-on-surface-variant/40" />
                        <p className="font-semibold text-on-surface">No IP records found for Today.</p>
                        <p className="text-xs text-on-surface-variant/80">
                          Switch to{" "}
                          <button
                            type="button"
                            onClick={() => setActiveTab("history")}
                            className="text-primary font-bold hover:underline cursor-pointer"
                          >
                            History IP
                          </button>{" "}
                          to view all recorded IP addresses.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Icon name="history" size={36} className="text-on-surface-variant/40" />
                        <p className="font-semibold text-on-surface">No allowed IP history records found.</p>
                        <p className="text-xs text-on-surface-variant/80">
                          {searchTerm || historyFilter !== "all"
                            ? "Try clearing search or date filters."
                            : 'Click "Add Allowed IP" to start.'}
                        </p>
                      </div>
                    )}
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
          {/* Backdrop overlay */}
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeModal} />

          {/* Modal Container */}
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name={editingItem ? "edit_document" : "lan"} size={22} className="text-primary" />
                {editingItem ? "Edit Allowed IP" : "Add Allowed IP"}
              </h3>
              <button
                onClick={closeModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* IP Address Input */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="ipAddress">
                  IP Address <span className="text-primary">*</span>
                </label>
                <input
                  id="ipAddress"
                  type="text"
                  value={formData.ipAddress}
                  onChange={(e) => setFormData({ ...formData, ipAddress: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-mono font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. 192.168.1.100 or 127.0.0.1"
                  required
                />
              </div>

              {/* Name / Label Input */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="name">
                  Name / Label <span className="text-primary">*</span>
                </label>
                <input
                  id="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. Main Office WiFi"
                  required
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Icon name="save" size={18} />
                  {editingItem ? "Update" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AllowedIPs;
