import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Icon from '../../../../components/Icon';
import FrequentlyAccessedStar from '../../../../components/FrequentlyAccessedStar';
import { useToast } from '../../../../context/ToastContext';
import { useConfirmation } from '../../../../context/ConfirmationContext';
import { getGuides, deleteGuide, updateGuideAccess } from '../../../../api/guideService';
import { getEmployees } from '../../../../api/employeeService';
import TableGuide from './TableGuide';

// Helper to resolve backend image and upload URLs
const getFileURL = (pathStr) => {
  if (!pathStr) return '';
  if (pathStr.startsWith('http://') || pathStr.startsWith('https://') || pathStr.startsWith('data:')) return pathStr;
  const backendBase = (import.meta.env.VITE_IMAGE_URL || 'http://localhost:3014/projectManagement-backend').replace(/\/+$/, '');
  const cleanPath = pathStr.replace(/\\/g, '/');
  return `${backendBase}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
};

const GuideHub = ({ isAdmin = true, defaultCategory = '' }) => {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();
  const currentUser = useSelector((state) => state.auth.user);

  const [guides, setGuides] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Viewing / Access Guideline Modal State
  const [viewingGuide, setViewingGuide] = useState(null);

  // Access Control Modal State (Admin only)
  const [employees, setEmployees] = useState([]);
  const [accessModalGuide, setAccessModalGuide] = useState(null);
  const [modalAccessType, setModalAccessType] = useState('all');
  const [modalAssignedEmployees, setModalAssignedEmployees] = useState([]);
  const [searchNonSelectedEmployees, setSearchNonSelectedEmployees] = useState('');
  const [searchSelectedEmployees, setSearchSelectedEmployees] = useState('');
  const [isSavingAccess, setIsSavingAccess] = useState(false);

  // Fetch guides from backend
  const fetchGuides = async () => {
    try {
      setIsLoading(true);
      const params = {};
      if (defaultCategory) params.category = defaultCategory;
      const res = await getGuides(params);
      const data = res.data || res.guides || [];
      setGuides(data);

      // If currently viewing a guide, update its reference
      if (viewingGuide) {
        const refreshed = data.find((g) => g._id === viewingGuide._id);
        if (refreshed) setViewingGuide(refreshed);
      }
    } catch (err) {
      console.error('Failed to fetch guidelines:', err);
      toast.error('Failed to load guidelines from database.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGuides();
  }, [defaultCategory]);

  // Load company employees for access management (Admin only)
  useEffect(() => {
    if (isAdmin) {
      getEmployees()
        .then((res) => {
          const list = res.employees || res.data || [];
          const activeList = list.filter(
            (e) => e.status !== "Inactive" && e.status !== "Relieved"
          );
          setEmployees(activeList);
        })
        .catch((err) => {
          console.error('Failed to load employees for access management:', err);
        });
    }
  }, [isAdmin]);

  // Helper to determine permission for a guide: 'admin' | 'edit' | 'view' | 'none'
  const getGuidePermission = (guide) => {
    if (isAdmin) return 'admin';
    if (!currentUser || !guide) return 'none';
    const empId = String(currentUser._id || currentUser.id);
    const assignment = guide.assignedEmployees?.find(
      (a) => String(a.employee?._id || a.employee) === empId
    );
    if (assignment) return assignment.permission; // 'view' or 'edit'
    if (guide.accessType === 'all' || !guide.accessType) return 'view';
    return 'none';
  };

  // Open Access Modal
  const handleOpenAccessModal = (guide) => {
    setAccessModalGuide(guide);
    setModalAccessType(guide.accessType || 'all');
    const existing = (guide.assignedEmployees || [])
      .filter((entry) => {
        const emp = entry.employee;
        if (!emp) return false;
        if (typeof emp === 'object') {
          return emp.status !== 'Inactive' && emp.status !== 'Relieved';
        }
        return true;
      })
      .map((entry) => ({
        employeeId: String(entry.employee?._id || entry.employee),
        permission: entry.permission || 'view',
      }));
    setModalAssignedEmployees(existing);
    setSearchNonSelectedEmployees('');
    setSearchSelectedEmployees('');
  };

  // Close Access Modal
  const handleCloseAccessModal = () => {
    setAccessModalGuide(null);
    setSearchNonSelectedEmployees('');
    setSearchSelectedEmployees('');
  };

  // Move employee to Selected (Assign)
  const handleAssignEmployee = (empId, permission = 'view') => {
    const idStr = String(empId);
    setModalAssignedEmployees((prev) => {
      if (prev.some((item) => item.employeeId === idStr)) return prev;
      return [...prev, { employeeId: idStr, permission }];
    });
  };

  // Move employee to Non-Selected (Unassign / Remove)
  const handleUnassignEmployee = (empId) => {
    const idStr = String(empId);
    setModalAssignedEmployees((prev) =>
      prev.filter((item) => item.employeeId !== idStr)
    );
  };

  // Switch Employee Permission (View vs Edit)
  const handleChangeEmployeePermission = (empId, permission) => {
    const idStr = String(empId);
    setModalAssignedEmployees((prev) =>
      prev.map((item) =>
        item.employeeId === idStr ? { ...item, permission } : item
      )
    );
  };

  // Select all employees
  const handleAssignAllEmployees = () => {
    setModalAssignedEmployees(
      employees.map((emp) => {
        const existing = modalAssignedEmployees.find(
          (item) => item.employeeId === String(emp._id)
        );
        return {
          employeeId: String(emp._id),
          permission: existing?.permission || 'view',
        };
      })
    );
  };

  // Deselect all employees
  const handleUnassignAllEmployees = () => {
    setModalAssignedEmployees([]);
  };

  // Dual-column filtering (matching Credentials.jsx)
  const assignedEmployeeIds = modalAssignedEmployees.map((a) => a.employeeId);

  const nonSelectedEmployeesList = employees.filter(
    (emp) => !assignedEmployeeIds.includes(String(emp._id))
  );

  const filteredNonSelected = nonSelectedEmployeesList.filter((emp) => {
    const term = searchNonSelectedEmployees.toLowerCase().trim();
    if (!term) return true;
    return (
      emp.name?.toLowerCase().includes(term) ||
      emp.email?.toLowerCase().includes(term) ||
      emp.position?.toLowerCase().includes(term)
    );
  });

  const selectedEmployeesList = employees.filter((emp) =>
    assignedEmployeeIds.includes(String(emp._id))
  );

  const filteredSelected = selectedEmployeesList.filter((emp) => {
    const term = searchSelectedEmployees.toLowerCase().trim();
    if (!term) return true;
    return (
      emp.name?.toLowerCase().includes(term) ||
      emp.email?.toLowerCase().includes(term) ||
      emp.position?.toLowerCase().includes(term)
    );
  });

  // Save Access Changes
  const handleSaveAccess = async () => {
    if (!accessModalGuide) return;
    try {
      setIsSavingAccess(true);
      const payload = {
        accessType: modalAccessType,
        assignedEmployees: modalAssignedEmployees.map((entry) => ({
          employee: entry.employeeId,
          permission: entry.permission,
        })),
      };

      const res = await updateGuideAccess(accessModalGuide._id, payload);
      if (res.success || res.guide) {
        toast.success(`Access permissions updated for "${accessModalGuide.title}"!`);
        await fetchGuides();
        handleCloseAccessModal();
      } else {
        toast.error(res.message || 'Failed to update access permissions.');
      }
    } catch (err) {
      console.error('Save access error:', err);
      toast.error(err.response?.data?.message || 'Failed to update access permissions.');
    } finally {
      setIsSavingAccess(false);
    }
  };

  // Filtered guidelines list
  const filteredGuides = useMemo(() => {
    return guides.filter((g) => {
      const term = searchTerm.toLowerCase().trim();
      return (
        !term ||
        g.title?.toLowerCase().includes(term) ||
        (typeof g.content === 'string' && g.content.toLowerCase().includes(term))
      );
    });
  }, [guides, searchTerm]);

  // Helper to convert text guide content into clean HTML
  const formatGuidelineContent = (rawContent) => {
    if (!rawContent) return '<p class="text-gray-400 italic">No content available.</p>';
    if (typeof rawContent === 'string') return rawContent;

    if (Array.isArray(rawContent.sections)) {
      let html = '';
      rawContent.sections.forEach((sec) => {
        if (sec.title) html += `<h2 class="text-lg font-bold text-gray-800 mt-4 mb-2">${sec.title}</h2>`;
        if (sec.note) html += `<blockquote class="border-l-4 border-primary pl-3 py-1 bg-primary/5 italic my-2">${sec.note}</blockquote>`;
        if (sec.content) html += `<div class="my-2">${sec.content}</div>`;
      });
      return html || '<p class="text-gray-400 italic">No content available.</p>';
    }

    return '<p class="text-gray-400 italic">No content available.</p>';
  };

  // Handle Delete Guideline
  const handleDelete = (guide) => {
    if (!isAdmin || !guide) return;

    confirm({
      title: 'Delete Guideline',
      message: `Are you sure you want to delete "${guide.title}"? This action cannot be undone.`,
      confirmText: 'Delete',
      type: 'danger',
      onConfirm: async () => {
        try {
          await deleteGuide(guide._id);
          toast.success(`Guideline "${guide.title}" deleted.`);
          await fetchGuides();
          if (viewingGuide?._id === guide._id) {
            setViewingGuide(null);
          }
        } catch (err) {
          console.error('Error deleting guideline:', err);
          toast.error('Failed to delete guideline.');
        }
      },
    });
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-5 w-full">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 w-full">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-primary/10 text-primary inline-flex">
                <Icon name="menu_book" size={22} />
              </span>
              Guidelines
            </h2>
            <FrequentlyAccessedStar
              name="Guidelines"
              icon="menu_book"
              size={22}
            />
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            Browse, access, and manage project documentation and dynamic table registries.
          </p>
        </div>

        {/* Add Guideline Action (Admin Only) */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate('/admin/guidelines/add')}
            className="px-4 py-2.5 bg-primary text-white rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
          >
            <Icon name="add_circle" size={18} />
            <span>Add Guideline</span>
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="w-full bg-white p-4 rounded-xl border border-outline-variant/30 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
          {/* Search Input */}
          <div className="relative w-full md:w-[380px]">
            <Icon
              name="search"
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/60 pointer-events-none"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search guidelines by title or content..."
              className="w-full h-10 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-10 pr-10 text-xs sm:text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <Icon name="close" size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Guidelines Table View */}
      {isLoading ? (
        <div className="w-full bg-white rounded-xl border border-outline-variant/30 p-12 text-center shadow-xs">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs sm:text-sm text-on-surface-variant font-medium">Loading guidelines...</p>
        </div>
      ) : filteredGuides.length === 0 ? (
        <div className="w-full bg-white rounded-xl border-2 border-dashed border-outline-variant/40 py-16 px-6 text-center shadow-xs flex flex-col items-center justify-center gap-3">
          <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Icon name="article" size={28} />
          </div>
          <div className="space-y-1 max-w-[440px]">
            <h3 className="text-base sm:text-lg font-bold text-on-surface">No Guidelines Found</h3>
            <p className="text-xs text-on-surface-variant">
              {searchTerm
                ? 'No guidelines match your search filters.'
                : 'No guidelines have been added yet.'}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin/guidelines/add')}
              className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <Icon name="add" size={16} />
              <span>Create First Guideline</span>
            </button>
          )}
        </div>
      ) : (
        /* GUIDELINES TABLE */
        <div className="bg-white rounded-xl border border-outline-variant/30 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/30 bg-surface-container/20 text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
                  <th className="py-3 px-4">Guideline Title</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Last Updated</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20 text-xs">
                {filteredGuides.map((guide) => {
                  const isTableGuide = guide.contentType === 'table';
                  const userPerm = getGuidePermission(guide);
                  const canEditThisGuide = isAdmin || userPerm === 'edit';

                  return (
                    <tr
                      key={guide._id}
                      className="hover:bg-surface-container/30 transition-colors group"
                    >
                      {/* Guideline Title & Description */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                              isTableGuide
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-blue-50 text-blue-600'
                            }`}
                          >
                            <Icon name={isTableGuide ? 'table_chart' : 'article'} size={18} />
                          </div>
                          <div className="min-w-0">
                            <span
                              onClick={() => setViewingGuide(guide)}
                              className="font-bold text-on-surface hover:text-primary transition-colors cursor-pointer block truncate text-sm"
                            >
                              {guide.title}
                            </span>
                            {guide.description && (
                              <p className="text-[11px] text-on-surface-variant line-clamp-1 mt-0.5">
                                {guide.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Format / Type */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 w-fit ${
                            isTableGuide
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                        >
                          <Icon name={isTableGuide ? 'table_chart' : 'article'} size={13} />
                          <span>{isTableGuide ? 'Dynamic Table' : 'Text Doc'}</span>
                        </span>
                      </td>

                      {/* Last Updated */}
                      <td className="py-3.5 px-4 text-on-surface-variant text-xs whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Icon name="schedule" size={14} className="text-on-surface-variant/70" />
                          <span>{formatDate(guide.updatedAt || guide.createdAt)}</span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Access / View Button (Icon Only) */}
                          <button
                            type="button"
                            onClick={() => setViewingGuide(guide)}
                            title="View Guideline"
                            className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-all cursor-pointer"
                          >
                            <Icon name="visibility" size={16} />
                          </button>

                          {/* Admin: Manage Access button shortcut */}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleOpenAccessModal(guide)}
                              title="Manage Employee Access & Permissions"
                              className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-all cursor-pointer"
                            >
                              <Icon name="manage_accounts" size={16} />
                            </button>
                          )}

                          {/* Edit: Admin or Employee with 'edit' permission */}
                          {canEditThisGuide && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  isAdmin
                                    ? `/admin/guidelines/${guide._id}/edit`
                                    : `/employees/guidelines/${guide._id}/edit`,
                                  { state: { guide } }
                                )
                              }
                              title="Edit Guideline"
                              className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all cursor-pointer"
                            >
                              <Icon name="edit" size={16} />
                            </button>
                          )}

                          {/* Admin Delete */}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDelete(guide)}
                              title="Delete Guideline"
                              className="p-1.5 rounded-lg text-error/70 hover:text-error hover:bg-error/10 transition-all cursor-pointer"
                            >
                              <Icon name="delete" size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ACCESS / VIEW GUIDELINE MODAL */}
      {viewingGuide && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setViewingGuide(null)}
          />
          <div
            className={`w-full max-h-[92vh] bg-white rounded-2xl border border-outline-variant/30 shadow-2xl flex flex-col overflow-hidden relative z-10 animate-in zoom-in-95 duration-150 ${
              viewingGuide.contentType === 'table' ? 'max-w-[1240px]' : 'max-w-[880px]'
            }`}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-outline-variant/20 bg-surface-container/10 flex items-start justify-between gap-4 flex-shrink-0">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${
                      viewingGuide.contentType === 'table'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                  >
                    <Icon name={viewingGuide.contentType === 'table' ? 'table_chart' : 'article'} size={12} />
                    <span>{viewingGuide.contentType === 'table' ? 'Dynamic Table' : 'Text Document'}</span>
                  </span>

                  {/* Access Status Badge */}
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewingGuide;
                        setViewingGuide(null);
                        handleOpenAccessModal(target);
                      }}
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold border border-outline-variant/40 bg-surface-container hover:bg-surface-container-high text-on-surface flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="manage_accounts" size={11} />
                      <span>{viewingGuide.accessType === 'restricted' ? `${viewingGuide.assignedEmployees?.length || 0} Assigned` : 'All Employees'}</span>
                    </button>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold border border-outline-variant/30 bg-surface-container text-on-surface-variant flex items-center gap-1">
                      <Icon name={getGuidePermission(viewingGuide) === 'edit' ? 'edit' : 'visibility'} size={11} />
                      <span>{getGuidePermission(viewingGuide) === 'edit' ? 'Can Edit' : 'View Only'}</span>
                    </span>
                  )}

                  {viewingGuide.updatedAt && (
                    <span className="text-[11px] text-on-surface-variant/70 flex items-center gap-1">
                      <Icon name="schedule" size={13} />
                      <span>Updated: {formatDate(viewingGuide.updatedAt)}</span>
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-xl font-bold text-on-surface break-words">
                  {viewingGuide.title}
                </h3>
              </div>

              {/* Header Actions */}
              <div className="flex items-center gap-2 flex-shrink-0">
                {(isAdmin || getGuidePermission(viewingGuide) === 'edit') && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingGuide;
                      setViewingGuide(null);
                      navigate(
                        isAdmin
                          ? `/admin/guidelines/${target._id}/edit`
                          : `/employees/guidelines/${target._id}/edit`,
                        { state: { guide: target } }
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/30 transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Icon name="edit" size={15} />
                    <span className="hidden sm:inline">Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingGuide(null)}
                  className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all cursor-pointer"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body: Render Dynamic Table OR Text Document */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 overscroll-contain">
              {viewingGuide.contentType === 'table' ? (
                <TableGuide
                  guide={viewingGuide}
                  isAdmin={isAdmin || getGuidePermission(viewingGuide) === 'edit'}
                  onGuideUpdated={fetchGuides}
                />
              ) : (
                <div
                  className="prose max-w-none text-on-surface text-sm sm:text-base leading-relaxed
                    [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-on-surface [&_h1]:my-3
                    [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-on-surface [&_h2]:my-2.5
                    [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-on-surface [&_h3]:my-2
                    [&_p]:my-2.5 [&_p]:leading-relaxed
                    [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2.5
                    [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2.5
                    [&_li]:my-1
                    [&_strong]:font-bold [&_em]:italic
                    [&_blockquote]:border-l-4 [&_blockquote]:border-primary [&_blockquote]:bg-primary/5 [&_blockquote]:py-2 [&_blockquote]:pl-4 [&_blockquote]:my-3 [&_blockquote]:italic [&_blockquote]:rounded-r
                    [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_table]:border [&_table]:border-outline-variant/40 [&_table]:text-xs sm:[&_table]:text-sm
                    [&_th]:border [&_th]:border-outline-variant/40 [&_th]:bg-surface-container/50 [&_th]:p-3 [&_th]:text-left [&_th]:font-semibold [&_th]:text-on-surface
                    [&_td]:border [&_td]:border-outline-variant/40 [&_td]:p-3 [&_td]:text-on-surface-variant
                    [&_tr:hover]:bg-surface-container/20
                  "
                  dangerouslySetInnerHTML={{
                    __html: formatGuidelineContent(viewingGuide.content),
                  }}
                />
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-4 border-t border-outline-variant/20 bg-surface-container/10 flex justify-end items-center flex-shrink-0">
              <button
                type="button"
                onClick={() => setViewingGuide(null)}
                className="px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MANAGE GUIDELINE ACCESS MODAL (Dual-Column: Selected vs Non-Selected)
      ========================================================= */}
      {isAdmin && accessModalGuide && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={handleCloseAccessModal}
          />

          {/* Modal Container */}
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[960px] max-h-[92vh] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30 my-auto animate-scale-in">
            {/* Header (Matching Credentials.jsx) */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/30 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                  <Icon name="user2" size={22} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-on-surface">
                      Manage Employee Access
                    </h3>
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
                      {accessModalGuide.title}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Select which employees can view or edit this guideline in their portal.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseAccessModal}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer flex-shrink-0"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Access Policy Bar (Under header) */}
            <div className="px-6 py-3 bg-surface-container/20 border-b border-outline-variant/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 flex-shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-on-surface uppercase tracking-wider">
                  Access Policy:
                </span>
                <span className="text-xs text-on-surface-variant">
                  {modalAccessType === 'all'
                    ? 'All active employees can view this guideline (assign below for edit permissions).'
                    : 'Only selected employees below can access this guideline.'}
                </span>
              </div>

              <div className="flex p-1 bg-surface-container rounded-xl border border-outline-variant/30 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setModalAccessType('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    modalAccessType === 'all'
                      ? 'bg-white text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Icon name="verified_user" size={15} />
                  <span>All Employees (Public)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalAccessType('restricted')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    modalAccessType === 'restricted'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Icon name="groups" size={15} />
                  <span>Specific Employees (Restricted)</span>
                </button>
              </div>
            </div>

            {/* Modal Body - Two-Column Layout with Center Divider (matching Credentials.jsx) */}
            <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 overflow-hidden">
              {/* Left Column: Non-Selected (Available) Employees */}
              <div className="flex flex-col min-w-0 flex-1 overflow-hidden">
                {/* Search Bar at Top */}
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
                      onClick={() => setSearchNonSelectedEmployees('')}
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
                        <Icon name={searchNonSelectedEmployees ? 'search' : 'check'} size={20} />
                      </div>
                      <p className="text-xs font-semibold text-on-surface">
                        {searchNonSelectedEmployees
                          ? 'No matching employees found'
                          : 'All employees selected'}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {searchNonSelectedEmployees
                          ? 'Try a different search keyword.'
                          : 'Every employee currently has access granted.'}
                      </p>
                    </div>
                  ) : (
                    filteredNonSelected.map((emp) => (
                      <div
                        key={emp._id}
                        onClick={() => handleAssignEmployee(emp._id, 'view')}
                        className="p-2.5 rounded-xl border border-outline-variant/20 bg-white hover:border-primary/40 hover:bg-primary/5 transition-all flex items-center gap-3 cursor-pointer group shadow-2xs"
                      >
                        {/* Square checkbox on the LEFT (matching Credentials.jsx) */}
                        <div className="w-5 h-5 rounded-md border-2 border-outline-variant/50 bg-white group-hover:border-primary group-hover:bg-primary/10 flex items-center justify-center transition-all flex-shrink-0">
                          <Icon
                            name="add"
                            size={13}
                            className="text-transparent group-hover:text-primary transition-colors"
                          />
                        </div>

                        {/* Avatar */}
                        {emp.photo || emp.avatar || emp.profileImage ? (
                          <img
                            src={getFileURL(emp.photo || emp.avatar || emp.profileImage)}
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
                          style={{ display: emp.photo || emp.avatar || emp.profileImage ? "none" : "flex" }}
                        >
                          {emp.name?.charAt(0)?.toUpperCase() || 'E'}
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
                    {assignedEmployeeIds.length}{' '}
                    {assignedEmployeeIds.length === 1 ? 'employee has' : 'employees have'} access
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
                        <Icon name={searchSelectedEmployees ? 'search' : 'person'} size={20} />
                      </div>
                      <p className="text-xs font-semibold text-on-surface">
                        {searchSelectedEmployees
                          ? 'No matching employees found'
                          : 'No employees selected'}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {searchSelectedEmployees
                          ? 'Try a different search keyword.'
                          : 'Select employees from the left column to grant them access.'}
                      </p>
                    </div>
                  ) : (
                    filteredSelected.map((emp) => {
                      const assignment = modalAssignedEmployees.find(
                        (item) => item.employeeId === String(emp._id)
                      );
                      const currentPermission = assignment?.permission || 'view';

                      return (
                        <div
                          key={emp._id}
                          className="p-2.5 rounded-xl border border-primary/20 bg-primary/[0.02] hover:border-error/30 hover:bg-error/[0.02] transition-all flex items-center justify-between gap-3 group shadow-2xs"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            {/* Bullet / Dot on the LEFT (matching Credentials.jsx) */}
                            <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mx-0.5" />

                            {/* Avatar */}
                            {emp.photo || emp.avatar || emp.profileImage ? (
                              <img
                                src={getFileURL(emp.photo || emp.avatar || emp.profileImage)}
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
                              style={{ display: emp.photo || emp.avatar || emp.profileImage ? "none" : "flex" }}
                            >
                              {emp.name?.charAt(0)?.toUpperCase() || 'E'}
                            </div>

                            {/* Text lines */}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-on-surface truncate flex items-center gap-1.5">
                                <span>{emp.name}</span>
                                <span
                                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                                    currentPermission === 'edit'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-primary/15 text-primary'
                                  }`}
                                >
                                  {currentPermission === 'edit' ? 'Can Edit' : 'View Only'}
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

                          {/* Right Controls: View vs Edit Toggle + Square Remove Button */}
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {/* Permission Toggle Pill */}
                            <div className="flex h-7 p-0.5 bg-surface-container rounded-lg border border-outline-variant/30">
                              <button
                                type="button"
                                onClick={() => handleChangeEmployeePermission(String(emp._id), 'view')}
                                className={`px-2 text-[11px] font-bold rounded flex items-center gap-1 transition-all cursor-pointer ${
                                  currentPermission === 'view'
                                    ? 'bg-white text-blue-700 shadow-2xs'
                                    : 'text-on-surface-variant hover:text-on-surface'
                                }`}
                                title="Grant View Only Permission"
                              >
                                <Icon name="visibility" size={12} />
                                <span>View</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChangeEmployeePermission(String(emp._id), 'edit')}
                                className={`px-2 text-[11px] font-bold rounded flex items-center gap-1 transition-all cursor-pointer ${
                                  currentPermission === 'edit'
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : 'text-on-surface-variant hover:text-on-surface'
                                }`}
                                title="Grant Edit Permission"
                              >
                                <Icon name="edit" size={12} />
                                <span>Edit</span>
                              </button>
                            </div>

                            {/* Square remove button on the RIGHT (matching Credentials.jsx) */}
                            <button
                              type="button"
                              onClick={() => handleUnassignEmployee(emp._id)}
                              className="w-7 h-7 rounded-lg border border-outline-variant/30 bg-white hover:border-error/40 hover:bg-error hover:text-white text-on-surface-variant flex items-center justify-center transition-all cursor-pointer flex-shrink-0 shadow-2xs"
                              title="Remove Access"
                            >
                              <Icon name="close" size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Footer (matching Credentials.jsx) */}
            <div className="px-6 py-3.5 border-t border-outline-variant/20 flex items-center justify-between bg-surface-container/30 flex-shrink-0">
              <div className="text-xs text-on-surface-variant">
                <span className="font-bold text-primary">{assignedEmployeeIds.length}</span> of{' '}
                <span className="font-semibold text-on-surface">{employees.length}</span> employees selected
                {' • '}
                Policy: <strong className="text-on-surface capitalize">{modalAccessType}</strong>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCloseAccessModal}
                  disabled={isSavingAccess}
                  className="px-4 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAccess}
                  disabled={isSavingAccess}
                  className="px-5 py-2 bg-primary text-white text-xs font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSavingAccess ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon name="save" size={15} />
                  )}
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GuideHub;
