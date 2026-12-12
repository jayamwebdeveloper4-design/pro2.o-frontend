import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import Pagination from '../../../components/Pagination';
import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { useToast } from "../../../context/ToastContext";
import { useConfirmation } from "../../../context/ConfirmationContext";
import {
  getClients,
  addClient,
  updateClient,
  deleteClient
} from "../../../api/clientService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

const toContactList = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const Clients = () => {
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const { isSubmitting, guard } = useSubmitGuard();
  const canEdit = user?.role === 'admin' || !!user?.permissions?.clients?.edit;
  const canDelete = user?.role === 'admin' || !!user?.permissions?.clients?.delete;
  const [clients, setClients] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalClients, setTotalClients] = useState(0);
  const PAGE_SIZE = 20;

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Form states
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // Debounce search input to avoid hitting server on every keystroke
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Reset to first page when search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  const fetchClientsList = async () => {
    try {
      setIsLoading(true);
      const res = await getClients({
        page: currentPage,
        limit: PAGE_SIZE,
        search: debouncedSearch
      });
      if (res.success && res.clients) {
        const mapped = res.clients.map(c => ({
          id: c._id,
          name: c.clientName,
          phone: c.phone,
          email: c.email
        }));
        setClients(mapped);

        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalClients(res.pagination.totalClients || 0);
        } else if (res.total !== undefined) {
          setTotalPages(res.totalPages || 1);
          setTotalClients(res.total || 0);
        } else {
          setTotalPages(1);
          setTotalClients(mapped.length);
        }
      }
    } catch (error) {
      console.error("fetchClientsList error:", error);
      toast.error("Failed to load clients");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchClientsList();
  }, [currentPage, debouncedSearch]);

  const openAddModal = () => {
    setEditingItem(null);
    setName("");
    setPhone("");
    setEmail("");
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setName(item.name || "");

    setPhone(toContactList(item.phone).join(', '));
    setEmail(toContactList(item.email).join(', '));

    const phoneVal = Array.isArray(item.phone) ? item.phone.join(", ") : (item.phone || "");
    const emailVal = Array.isArray(item.email) ? item.email.join(", ") : (item.email || "");
    setPhone(phoneVal);
    setEmail(emailVal);

    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
  };

  const handleSubmit = guard(async (e) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !email.trim()) {
      toast.error("Please fill in all fields");
      return;
    }

    // Validate comma-separated emails
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const emailsList = email.split(',').map(e => e.trim()).filter(Boolean);
    if (emailsList.length === 0) {
      toast.error("Please enter at least one email address");
      return;
    }
    for (const em of emailsList) {
      if (!emailRegex.test(em)) {
        toast.error(`Please enter a valid email address: "${em}"`);
        return;
      }
    }

    // Process comma-separated phone numbers
    const phonesList = phone.split(',').map(p => p.trim()).filter(Boolean);
    if (phonesList.length === 0) {
      toast.error("Please enter at least one phone number");
      return;
    }

    const formattedEmail = emailsList.join(', ');
    const formattedPhone = phonesList.join(', ');

    try {
      const payload = {
        clientName: name.trim(),
        phone: formattedPhone,
        email: formattedEmail
      };

      if (editingItem) {
        // Edit mode
        const res = await updateClient(editingItem.id, payload);
        if (res.success) {
          toast.success("Client updated successfully");
          closeModal();
          fetchClientsList();
        }
      } else {
        // Add mode
        const res = await addClient(payload);
        if (res.success && res.client) {
          toast.success("Client added successfully");
          closeModal();
          fetchClientsList();
        }
      }
    } catch (error) {
      console.error("Save client error:", error);
      toast.error(error.response?.data?.message || "Failed to save client");
    }
  });

  const handleDelete = (id) => {
    const cli = clients.find(c => c.id === id);
    confirm({
      title: "Delete Client",
      message: `Are you sure you want to delete client "${cli?.name || 'this client'}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteClient(id);
          if (res.success) {
            toast.success("Client deleted successfully");
            fetchClientsList();
          }
        } catch (error) {
          console.error("Delete client error:", error);
          toast.error(error.response?.data?.message || "Failed to delete client");
        }
      }
    });
  };

  // Filtered clients list directly from server-side query
  const displayedClients = clients;

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Clients</h2>
            <FrequentlyAccessedStar
              name="Client list"
              path="/admin/clients"
              icon="person"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Manage your accounts, client details, and contact information.
          </p>
        </div>
        {canEdit && (
          <button
            onClick={openAddModal}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
          >
            <Icon name="add_circle" size={18} />
            Add Client
          </button>
        )}
      </div>

      {/* Toolbar - Search */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        <div className="relative w-full md:w-[350px] lg:w-[420px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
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
      </div>

      {/* Table section */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                  S.No.
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Client Name
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Phone
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Email
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={5}
                  message="Loading clients..."
                  subMessage="Fetching client roster and contact information."
                  icon="groups"
                />
              ) : displayedClients.length > 0 ? (
                displayedClients.map((client, index) => (
                  <tr
                    key={client.id}
                    className="hover:bg-surface-container-lowest/50 transition-colors"
                  >
                    <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[70px]">
                      {(currentPage - 1) * PAGE_SIZE + index + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-on-surface text-sm">{client.name}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-on-surface-variant text-sm font-medium">
                        {toContactList(client.phone).length > 0 ? (
                          <div className="flex flex-col gap-0.5">
                            {toContactList(client.phone).map((p, idx) => (
                              <span key={idx} className="truncate">{p}</span>
                            ))}
                          </div>
                        ) : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-on-surface-variant text-sm font-medium">
                        {toContactList(client.email).length > 0 ? (
                          <div className="flex flex-col gap-0.5">
                            {toContactList(client.email).map((em, idx) => (
                              <span key={idx} className="truncate">{em}</span>
                            ))}
                          </div>
                        ) : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center w-[120px]">
                      <div className="flex justify-center gap-1">
                        {canEdit && (
                          <button
                            onClick={() => openEditModal(client)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Edit"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => handleDelete(client.id)}
                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Delete"
                          >
                            <Icon name="delete" size={18} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="5"
                    className="py-6 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No clients found. Click "Add Client" to create a new client record.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Reusable Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalClients}
          pageSize={PAGE_SIZE}
          onPageChange={(page) => setCurrentPage(page)}
          itemLabel="clients"
          isLoading={isLoading}
        />
      </div>

      {/* Pop-up modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop overlay */}
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={closeModal} />

          {/* Modal Container */}
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name={editingItem ? "edit_document" : "person_add"} size={22} className="text-primary" />
                {editingItem ? "Edit Client" : "Add Client"}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Client Name */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="name">
                  Client Name <span className="text-primary">*</span>
                </label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. Acme Corp"
                  required
                />
              </div>

              {/* Phone */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="phone">
                  Phone Number <span className="text-primary">*</span>
                </label>
                <input
                  id="phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. +91 98765 43210, +91 91234 56789"
                  required
                />
                <p className="text-[11px] text-on-surface-variant/70">
                  You can enter multiple phone numbers separated by commas.
                </p>
              </div>

              {/* Email */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="email">
                  Email Address <span className="text-primary">*</span>
                </label>
                <input
                  id="email"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. contact@acme.com, info@acme.com"
                  required
                />
                <p className="text-[11px] text-on-surface-variant/70">
                  You can enter multiple email addresses separated by commas.
                </p>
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
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Icon name="sync" size={18} className="animate-spin" />
                      <span>{editingItem ? "Updating..." : "Saving..."}</span>
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={18} />
                      <span>{editingItem ? "Update" : "Save"}</span>
                    </>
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

export default Clients;