import React, { useState, useEffect } from "react";
import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import { TableLoader } from "../../../components/Loader";
import Pagination from "../../../components/Pagination";
import { useToast } from "../../../context/ToastContext";
import { getCredentials, getEmployeeCredentials } from "../../../api/credentialsService";

const EmployeeCredentials = () => {
  const toast = useToast();
  const [credentials, setCredentials] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [viewingCredential, setViewingCredential] = useState(null);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCredentials, setTotalCredentials] = useState(0);
  const PAGE_SIZE = 20;

  // Visibility toggle for individual passwords (id -> boolean)
  const [visiblePasswords, setVisiblePasswords] = useState({});

  // Debounce search input to avoid spamming the backend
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

  const fetchMyCredentials = async () => {
    try {
      setIsLoading(true);
      // Calls endpoint that returns only credentials assigned to this employee
      const res = await getEmployeeCredentials({
        page: currentPage,
        limit: PAGE_SIZE,
        search: debouncedSearch
      }).catch(() =>
        getCredentials({
          page: currentPage,
          limit: PAGE_SIZE,
          search: debouncedSearch
        })
      );

      if (res.success || Array.isArray(res.credentials || res.data)) {
        const rawCreds = res.credentials || res.data || [];
        setCredentials(rawCreds);

        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalCredentials(res.pagination.totalItems ?? res.pagination.totalCredentials ?? 0);
        } else if (res.total !== undefined) {
          setTotalPages(res.totalPages || 1);
          setTotalCredentials(res.total || 0);
        } else {
          setTotalPages(1);
          setTotalCredentials(rawCreds.length);
        }
      }
    } catch (error) {
      console.error("fetchMyCredentials error:", error);
      toast.error("Failed to load your credentials.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMyCredentials();
  }, [currentPage, debouncedSearch]);

  // Toggle single password visibility
  const togglePasswordVisibility = (id) => {
    setVisiblePasswords((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Copy to clipboard helper
  const handleCopy = (text, label) => {
    if (!text) {
      toast.error(`No ${label.toLowerCase()} available to copy.`);
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => toast.success(`${label} copied to clipboard!`),
      () => toast.error(`Failed to copy ${label.toLowerCase()}`)
    );
  };

  // Displayed credentials (server-side filtered and paginated)
  const displayedCredentials = credentials;

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface flex items-center gap-2">
              <Icon name="password" size={28} className="text-primary" />
              My Credentials
            </h2>
            <FrequentlyAccessedStar
              name="Credentials"
              path="/employees/credentials"
              icon="password"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Access keys, service accounts, and tool logins assigned to you by administrators.
          </p>
        </div>
      </div>

      {/* Info Notice Card */}
      <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex items-start gap-3 text-xs text-on-surface">
        <Icon name="security" size={20} className="text-primary flex-shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-bold text-primary">Confidential Security Notice:</span> These credentials are
          provisioned for authorized company use only. Do not share or redistribute these passwords with third parties.
        </div>
      </div>

      {/* Search & View Mode Toolbar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        <div className="relative w-full md:w-[380px] flex-shrink-0">
          <Icon
            name="search"
            size={20}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by URL or username..."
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

        <div className="flex items-center justify-between md:justify-end gap-3">
          <div className="text-xs font-semibold text-on-surface-variant">
            Total <span className="text-primary font-bold">{totalCredentials}</span> assigned credentials
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bg-white rounded-xl shadow-xs border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[65px] text-center">
                  S.No.
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[200px]">
                  Account / Service
                </th>

                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[170px]">
                  Username
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[200px]">
                  Password
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                  Status
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[140px]">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={6}
                  message="Loading your assigned credentials..."
                  subMessage="Fetching credentials assigned to your profile."
                  icon="vpn_key"
                />
              ) : displayedCredentials.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-on-surface-variant">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant/60">
                        <Icon name="lock_clock" size={24} />
                      </div>
                      <h3 className="text-sm font-bold text-on-surface">No Credentials Found</h3>
                      <p className="text-xs text-on-surface-variant max-w-[420px] mx-auto text-center leading-relaxed">
                        {searchTerm
                          ? "No credentials match your search query."
                          : "Your administrator has not assigned any system or third-party credentials to your profile yet."}
                      </p>
                      {searchTerm && (
                        <button
                          onClick={() => {
                            setSearchTerm("");
                            setDebouncedSearch("");
                            setCurrentPage(1);
                          }}
                          className="mt-1 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer"
                        >
                          Clear Search
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                displayedCredentials.map((cred, index) => {
                  const isPassVisible = !!visiblePasswords[cred._id];
                  const uname = cred.username || cred.usernamne || "";
                  const formattedUrl = cred.url
                    ? cred.url.startsWith("http")
                      ? cred.url
                      : `https://${cred.url}`
                    : null;

                  return (
                    <tr
                      key={cred._id}
                      className="hover:bg-surface-container-lowest transition-colors group"
                    >
                      {/* S.No. */}
                      <td className="py-3.5 px-4 text-xs font-semibold text-on-surface-variant text-center">
                        {(currentPage - 1) * PAGE_SIZE + index + 1}
                      </td>

                      {/* Account / Service */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                            <Icon name="key" size={18} />
                          </div>
                          <div className="min-w-0">
                            {cred.url ? (
                              <a
                                href={formattedUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm font-semibold text-primary hover:underline flex items-center gap-1.5 inline-flex"
                              >
                                <span className="truncate max-w-[200px]">{cred.url}</span>
                                <Icon name="open_in_new" size={13} />
                              </a>
                            ) : (
                              <span className="text-[11px] text-on-surface-variant font-medium">
                                Assigned Credential
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      {/* Username */}
                      <td className="py-3.5 px-4">
                        {uname ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-mono text-on-surface font-semibold bg-surface-container-low px-2 py-1 rounded border border-outline-variant/20 select-all max-w-[130px] truncate">
                              {uname}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(uname, "Username")}
                              title="Copy username"
                              className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer flex-shrink-0"
                            >
                              <Icon name="content_copy" size={14} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-on-surface-variant/50 italic">—</span>
                        )}
                      </td>

                      {/* Password */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono text-on-surface font-bold bg-surface-container-low px-2 py-1 rounded border border-outline-variant/20 tracking-wider select-all max-w-[130px] truncate">
                            {isPassVisible ? cred.password : "••••••••••••"}
                          </span>
                          <button
                            type="button"
                            onClick={() => togglePasswordVisibility(cred._id)}
                            title={isPassVisible ? "Hide password" : "Show password"}
                            className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer flex-shrink-0"
                          >
                            <Icon name={isPassVisible ? "visibility_off" : "visibility"} size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(cred.password, "Password")}
                            title="Copy password"
                            className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer flex-shrink-0"
                          >
                            <Icon name="content_copy" size={14} />
                          </button>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                          <Icon name="check_circle" size={12} className="text-emerald-600" />
                          Active
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingCredential(cred)}
                            className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                            title="View Full Details"
                          >
                            <Icon name="visibility" size={17} />
                          </button>

                          {formattedUrl ? (
                            <a
                              href={formattedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-lg font-semibold text-xs bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-white transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                              title="Visit Portal"
                            >
                              <span>Visit</span>
                              <Icon name="open_in_new" size={13} />
                            </a>
                          ) : (
                            <span className="text-[11px] text-on-surface-variant/40 italic">
                              No URL
                            </span>
                          )}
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

      {/* Credential Details Modal */}
      {viewingCredential && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setViewingCredential(null)}
          />

          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[500px] overflow-hidden relative z-10 border border-outline-variant/30 my-auto">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name="key" size={22} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-on-surface truncate max-w-[280px]">
                    {viewingCredential.url || "Credential Details"}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                    <Icon name="check_circle" size={12} />
                    Active Access
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingCredential(null)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4">
              {/* Portal URL */}
              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">
                  Login Link
                </label>
                {viewingCredential.url ? (
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/20 flex items-center justify-between gap-2">
                    <a
                      href={
                        viewingCredential.url.startsWith("http")
                          ? viewingCredential.url
                          : `https://${viewingCredential.url}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary font-mono hover:underline truncate inline-flex items-center gap-1"
                    >
                      <span className="truncate">{viewingCredential.url}</span>
                      <Icon name="open_in_new" size={14} className="flex-shrink-0" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(viewingCredential.url, "URL")}
                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer flex-shrink-0"
                    >
                      <Icon name="content_copy" size={14} />
                      Copy
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-on-surface-variant/60 italic p-3 bg-surface-container-low rounded-lg">
                    No URL provided
                  </div>
                )}
              </div>

              {/* Username */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Username
                  </label>
                  {(viewingCredential.username || viewingCredential.usernamne) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          viewingCredential.username || viewingCredential.usernamne,
                          "Username"
                        )
                      }
                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="content_copy" size={13} />
                      Copy Username
                    </button>
                  )}
                </div>
                <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/20 font-mono text-sm font-semibold text-on-surface select-all">
                  {viewingCredential.username || viewingCredential.usernamne || "—"}
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Password
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePasswordVisibility(viewingCredential._id)}
                      className="text-xs text-on-surface-variant hover:text-on-surface font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Icon
                        name={visiblePasswords[viewingCredential._id] ? "visibility_off" : "visibility"}
                        size={14}
                      />
                      {visiblePasswords[viewingCredential._id] ? "Hide" : "Show"}
                    </button>
                    <span className="text-outline-variant">|</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(viewingCredential.password, "Password")}
                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="content_copy" size={13} />
                      Copy Password
                    </button>
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/20 font-mono text-sm font-bold text-on-surface flex items-center justify-between">
                  <span className="select-all truncate">
                    {visiblePasswords[viewingCredential._id]
                      ? viewingCredential.password
                      : "••••••••••••••••••••"}
                  </span>
                  <button
                    type="button"
                    onClick={() => togglePasswordVisibility(viewingCredential._id)}
                    className="text-on-surface-variant hover:text-primary transition-colors cursor-pointer ml-2 flex-shrink-0"
                    title={
                      visiblePasswords[viewingCredential._id] ? "Hide password" : "Show password"
                    }
                  >
                    <Icon
                      name={visiblePasswords[viewingCredential._id] ? "visibility_off" : "visibility"}
                      size={18}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-surface-container/20 border-t border-outline-variant/20 flex items-center justify-between">
              <span className="text-xs text-on-surface-variant">
                Assigned by Admin • Confidential
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewingCredential(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
                >
                  Close
                </button>
                {viewingCredential.url && (
                  <a
                    href={
                      viewingCredential.url.startsWith("http")
                        ? viewingCredential.url
                        : `https://${viewingCredential.url}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-primary text-white hover:bg-primary/90 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Open Portal</span>
                    <Icon name="open_in_new" size={14} />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmployeeCredentials;

