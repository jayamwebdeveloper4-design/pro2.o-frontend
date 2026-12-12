import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import {
  getProjectCredentials,
  addProjectCredential,
  updateProjectCredential,
  deleteProjectCredential
} from '../api/projectService';
import { useToast } from '../context/ToastContext';

const PRESET_TITLES = [
  "Admin Panel",
  "cPanel",
  "Database",
  "Hosting"
];

export default function ProjectCredentialsModal({
  isOpen,
  onClose,
  project,
  onCredentialsChange
}) {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [credentials, setCredentials] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    title: 'Admin Panel',
    url: '',
    username: '',
    password: '',
    notes: ''
  });
  const [showFormPassword, setShowFormPassword] = useState(false);

  // Card view state
  const [showPasswordMap, setShowPasswordMap] = useState({});
  const [copiedKey, setCopiedKey] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const projectId = project?.id || project?._id;
  const projectName = project?.name || project?.projectName || 'Project';
  const clientName = project?.client || project?.clientName || '';

  useEffect(() => {
    if (isOpen && projectId) {
      fetchCredentials();
    } else {
      setCredentials([]);
      setShowForm(false);
      setEditingId(null);
      setSearchQuery('');
      setConfirmDeleteId(null);
    }
  }, [isOpen, projectId]);

  const fetchCredentials = async () => {
    setLoading(true);
    try {
      const res = await getProjectCredentials(projectId);
      if (res.success) {
        setCredentials(res.credentials || []);
      }
    } catch (err) {
      console.error('Failed to load project credentials:', err);
      // Fallback to local project credentials if available
      if (Array.isArray(project?.credentials)) {
        setCredentials(project.credentials);
      } else {
        toast.error(err.response?.data?.message || 'Failed to load credentials');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormData({
      title: 'Admin Panel',
      url: '',
      username: '',
      password: '',
      notes: ''
    });
    setShowFormPassword(false);
    setShowForm(true);
  };

  const handleOpenEdit = (cred) => {
    setEditingId(cred._id);
    setFormData({
      title: cred.title || 'Admin Panel',
      url: cred.url || '',
      username: cred.username || '',
      password: cred.password || '',
      notes: cred.notes || ''
    });
    setShowFormPassword(false);
    setShowForm(true);
  };

  const handleCancelForm = () => {
    setShowForm(false);
    setEditingId(null);
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.warning('Please enter a credential title or service name');
      return;
    }
    if (!formData.url.trim() && !formData.username.trim() && !formData.password.trim() && !formData.notes.trim()) {
      toast.warning('Please fill in at least one credential detail (URL, username, password, or notes)');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const res = await updateProjectCredential(projectId, editingId, formData);
        if (res.success) {
          toast.success('Credential updated successfully');
          const updatedList = res.credentials || [];
          setCredentials(updatedList);
          if (onCredentialsChange) onCredentialsChange(projectId, updatedList);
          setShowForm(false);
          setEditingId(null);
        }
      } else {
        const res = await addProjectCredential(projectId, formData);
        if (res.success) {
          toast.success('Credential added successfully');
          const updatedList = res.credentials || [];
          setCredentials(updatedList);
          if (onCredentialsChange) onCredentialsChange(projectId, updatedList);
          setShowForm(false);
        }
      }
    } catch (err) {
      console.error('Error saving credential:', err);
      toast.error(err.response?.data?.message || 'Failed to save credential');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (credId) => {
    setSubmitting(true);
    try {
      const res = await deleteProjectCredential(projectId, credId);
      if (res.success) {
        toast.success('Credential deleted successfully');
        const updatedList = res.credentials || [];
        setCredentials(updatedList);
        if (onCredentialsChange) onCredentialsChange(projectId, updatedList);
        setConfirmDeleteId(null);
      }
    } catch (err) {
      console.error('Error deleting credential:', err);
      toast.error(err.response?.data?.message || 'Failed to delete credential');
    } finally {
      setSubmitting(false);
    }
  };

  const copyToClipboard = async (text, key, label) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`${label} copied to clipboard`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch (err) {
      // Fallback
      try {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
        setCopiedKey(key);
        toast.success(`${label} copied to clipboard`);
        setTimeout(() => setCopiedKey(null), 2000);
      } catch (e) {
        toast.error('Failed to copy to clipboard');
      }
    }
  };

  const togglePasswordVisibility = (credId) => {
    setShowPasswordMap(prev => ({
      ...prev,
      [credId]: !prev[credId]
    }));
  };

  const filteredCredentials = credentials.filter(cred => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (cred.title && cred.title.toLowerCase().includes(q)) ||
      (cred.url && cred.url.toLowerCase().includes(q)) ||
      (cred.username && cred.username.toLowerCase().includes(q)) ||
      (cred.notes && cred.notes.toLowerCase().includes(q)) ||
      (cred.addedBy && cred.addedBy.toLowerCase().includes(q))
    );
  });

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch (_) {
      return '';
    }
  };

  if (!isOpen || !project) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-outline-variant/30 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white flex items-center justify-between shadow-sm flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center ring-1 ring-white/30 shadow-inner">
              <Icon name="vpn_key" size={22} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight">Project Credentials</h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white ring-1 ring-white/30">
                  {credentials.length} {credentials.length === 1 ? 'Record' : 'Records'}
                </span>
              </div>
              <p className="text-xs text-emerald-100 flex items-center gap-1.5 mt-0.5">
                <span className="font-semibold">{projectName}</span>
                {clientName && (
                  <>
                    <span className="opacity-60">•</span>
                    <span className="opacity-90">Client: {clientName}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-all cursor-pointer"
            title="Close"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Action Bar & Search */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by title, url, username, or notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>

          {!showForm && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm hover:shadow active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <Icon name="add" size={16} />
              <span>Add Credential</span>
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Add / Edit Form Card */}
          {showForm && (
            <form
              onSubmit={handleSubmitForm}
              className="bg-emerald-50/50 border border-emerald-200/80 rounded-xl p-5 shadow-sm space-y-4 animate-fade-in"
            >
              <div className="flex items-center justify-between border-b border-emerald-200/60 pb-3">
                <div className="flex items-center gap-2">
                  <Icon name={editingId ? "edit" : "vpn_key"} size={18} className="text-emerald-700" />
                  <span className="font-extrabold text-sm text-emerald-900">
                    {editingId ? 'Edit Credential' : 'Add New Credential'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCancelForm}
                  className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {/* Preset Chips */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Quick Presets
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_TITLES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, title: preset }))}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        formData.title === preset
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title & URL */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Title / Service <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Admin Panel, cPanel, WordPress"
                    value={formData.title}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Login Link / URL
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="https://example.com/admin"
                      value={formData.url}
                      onChange={(e) => setFormData(prev => ({ ...prev, url: e.target.value }))}
                      className="w-full px-3 py-2 pr-8 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                    {formData.url && (
                      <a
                        href={formData.url.startsWith('http') ? formData.url : `https://${formData.url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-emerald-600 hover:text-emerald-700 p-1"
                        title="Test link in new tab"
                      >
                        <Icon name="open_in_new" size={14} />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Username & Password */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Username / Email / Account
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. admin or admin@client.com"
                    value={formData.username}
                    onChange={(e) => setFormData(prev => ({ ...prev, username: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Password / Secret
                  </label>
                  <div className="relative">
                    <input
                      type={showFormPassword ? "text" : "password"}
                      placeholder="Enter password..."
                      value={formData.password}
                      onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                      className="w-full px-3 py-2 pr-9 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFormPassword(!showFormPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showFormPassword ? "Hide password" : "Show password"}
                    >
                      <Icon name={showFormPassword ? "visibility_off" : "visibility"} size={16} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Additional Notes / Port / Instructions
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. 2FA backup codes in safe, staging database name, custom SSH port..."
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-emerald-200/60">
                <button
                  type="button"
                  onClick={handleCancelForm}
                  disabled={submitting}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-white border border-slate-200 rounded-lg transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-all shadow-sm active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <Icon name="check" size={15} />
                  <span>{submitting ? 'Saving...' : editingId ? 'Update Credential' : 'Save Credential'}</span>
                </button>
              </div>
            </form>
          )}

          {/* List Content */}
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <div className="w-8 h-8 border-3 border-emerald-500/20 border-t-emerald-600 rounded-full animate-spin" />
              <span className="text-xs font-medium">Loading credentials...</span>
            </div>
          ) : filteredCredentials.length === 0 ? (
            <div className="py-12 px-4 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                <Icon name="vpn_key" size={24} />
              </div>
              <h3 className="text-sm font-bold text-slate-800 mb-1">
                {searchQuery ? 'No matching credentials found' : 'No credentials saved for this project'}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                {searchQuery
                  ? `No credentials match "${searchQuery}". Clear your search or try another query.`
                  : 'Store admin panel links, hosting access, usernames, and passwords for this project. Accessible to assigned employees and admin.'}
              </p>
              {!showForm && !searchQuery && (
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Icon name="add" size={16} />
                  <span>Add First Credential</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCredentials.map((cred) => {
                const isPasswordShown = Boolean(showPasswordMap[cred._id]);
                const isDeleting = confirmDeleteId === cred._id;
                const hasUrl = Boolean(cred.url && cred.url.trim());
                const fullUrl = hasUrl
                  ? (cred.url.startsWith('http://') || cred.url.startsWith('https://') ? cred.url : `https://${cred.url}`)
                  : '';

                return (
                  <div
                    key={cred._id}
                    className="bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-4.5 shadow-xs hover:shadow-md transition-all duration-200 group"
                  >
                    {/* Top Row: Title, addedBy, Actions */}
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 mb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                          <Icon name="vpn_key" size={17} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-extrabold text-sm text-slate-900 leading-tight">
                              {cred.title || 'Admin Panel'}
                            </h4>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 uppercase tracking-wider">
                              {cred.addedByRole || 'Project Credential'}
                            </span>
                          </div>
                          {(cred.addedBy || cred.createdAt) && (
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Added by <span className="font-semibold text-slate-600">{cred.addedBy || 'Admin'}</span>
                              {cred.createdAt && ` on ${formatDate(cred.createdAt)}`}
                              {cred.updatedBy && cred.updatedBy !== cred.addedBy && (
                                <span> • Updated by {cred.updatedBy}</span>
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Action buttons (Edit & Delete) */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(cred)}
                          disabled={submitting}
                          className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit Credential"
                        >
                          <Icon name="edit" size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cred._id)}
                          disabled={submitting}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete Credential"
                        >
                          <Icon name="delete" size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Inline Delete Confirmation */}
                    {isDeleting && (
                      <div className="mb-3 p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2 animate-fade-in">
                        <div className="flex items-center gap-2 text-rose-800 text-xs font-semibold">
                          <Icon name="warning" size={16} className="text-rose-600 flex-shrink-0" />
                          <span>Delete "{cred.title}"? This cannot be undone.</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={submitting}
                            className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-slate-800 bg-white border border-slate-200 rounded cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cred._id)}
                            disabled={submitting}
                            className="px-2.5 py-1 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded transition-all cursor-pointer shadow-xs active:scale-95"
                          >
                            {submitting ? 'Deleting...' : 'Confirm'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Credential Data Fields */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {/* URL / Admin Link */}
                      {hasUrl && (
                        <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 flex items-center justify-between gap-2 md:col-span-2">
                          <div className="flex items-center gap-2 overflow-hidden min-w-0">
                            <Icon name="link" size={16} className="text-emerald-600 flex-shrink-0" />
                            <div className="truncate min-w-0">
                              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                                URL / Admin Link
                              </span>
                              <a
                                href={fullUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-emerald-700 hover:underline truncate block"
                                title={cred.url}
                              >
                                {cred.url}
                              </a>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <a
                              href={fullUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors"
                              title="Open link in new tab"
                            >
                              <Icon name="open_in_new" size={15} />
                            </a>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(cred.url, `${cred._id}-url`, 'Link')}
                              className="px-2 py-1 text-[11px] font-bold rounded bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="Copy URL"
                            >
                              <Icon name={copiedKey === `${cred._id}-url` ? "check" : "content_copy"} size={13} />
                              <span>{copiedKey === `${cred._id}-url` ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Username */}
                      <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 flex items-center justify-between gap-2">
                        <div className="overflow-hidden min-w-0">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                            Username / Account
                          </span>
                          <span className="font-semibold text-slate-800 truncate block select-all" title={cred.username || '—'}>
                            {cred.username || <span className="text-slate-400 italic font-normal">None</span>}
                          </span>
                        </div>
                        {cred.username && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(cred.username, `${cred._id}-user`, 'Username')}
                            className="px-2 py-1 text-[11px] font-bold rounded bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer flex items-center gap-1 shadow-2xs flex-shrink-0"
                            title="Copy Username"
                          >
                            <Icon name={copiedKey === `${cred._id}-user` ? "check" : "content_copy"} size={13} />
                            <span>{copiedKey === `${cred._id}-user` ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                      </div>

                      {/* Password */}
                      <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 flex items-center justify-between gap-2">
                        <div className="overflow-hidden min-w-0">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                            Password
                          </span>
                          <span className="font-mono font-semibold text-slate-800 truncate block select-all">
                            {cred.password ? (
                              isPasswordShown ? cred.password : '••••••••••••'
                            ) : (
                              <span className="text-slate-400 italic font-sans font-normal">None</span>
                            )}
                          </span>
                        </div>
                        {cred.password && (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => togglePasswordVisibility(cred._id)}
                              className="p-1 text-slate-500 hover:text-slate-700 hover:bg-white rounded transition-colors cursor-pointer"
                              title={isPasswordShown ? "Mask password" : "Show password"}
                            >
                              <Icon name={isPasswordShown ? "visibility_off" : "visibility"} size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(cred.password, `${cred._id}-pass`, 'Password')}
                              className="px-2 py-1 text-[11px] font-bold rounded bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                              title="Copy Password"
                            >
                              <Icon name={copiedKey === `${cred._id}-pass` ? "check" : "content_copy"} size={13} />
                              <span>{copiedKey === `${cred._id}-pass` ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Notes (if any) */}
                      {cred.notes && (
                        <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-2.5 md:col-span-2 text-slate-700 flex items-start gap-2">
                          <Icon name="info" size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] uppercase font-bold text-amber-800 block tracking-wider">
                              Notes / Instructions
                            </span>
                            <p className="text-xs text-slate-700 whitespace-pre-wrap mt-0.5 font-medium leading-relaxed">
                              {cred.notes}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-outline-variant/20 flex items-center justify-between text-xs text-slate-500 flex-shrink-0">
          <div className="flex items-center gap-1.5 text-slate-400">
            <Icon name="lock" size={14} className="text-emerald-600" />
            <span>Shared with assigned developers & admins on this project</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-300 rounded-lg transition-all cursor-pointer shadow-2xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
