import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from 'react';

import { useSelector } from 'react-redux';

import { useToast } from '../../../context/ToastContext';

import { useConfirmation } from '../../../context/ConfirmationContext';

import {
  getDesignations,
  addDesignation,
  updateDesignation,
  deleteDesignation
} from '../../../api/designationService';
import useSubmitGuard from '../../../hooks/useSubmitGuard';

const DESIGNATION_TYPES = ['Intern', 'Trainee', 'Junior', 'Mid-Level', 'Senior', 'Lead'];
const POSITION_TYPES = ['Developer', 'Co-Ordinator'];

function Designations() {
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const { isSubmitting, guard } = useSubmitGuard();
  const canEdit = user?.role === 'admin' || !!user?.permissions?.roles?.edit;
  const canDelete = user?.role === 'admin' || !!user?.permissions?.roles?.delete;
  const [designations, setDesignations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Form states
  const [title, setTitle] = useState('');
  const [salary, setSalary] = useState('');
  const [type, setType] = useState('Intern');
  const [positionType, setPositionType] = useState('Developer');

  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchDesignations();
  }, []);

  const fetchDesignations = async () => {
    try {
      setIsLoading(true);
      const data = await getDesignations();
      if (data.success) {
        const mapped = data.designations.map(d => ({
          id: d._id,
          title: d.position,
          salary: parseFloat(d.salary) || 0,
          type: d.type,
          positionType: d.positionType || 'Developer'
        }));
        setDesignations(mapped);
      }
    } catch (err) {
      console.error("fetchDesignations error:", err);
      toast.error("Failed to load designations");
    } finally {
      setIsLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    setTitle('');
    setSalary('');
    setType('Intern');
    setPositionType('Developer');
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setTitle(item.title);
    setSalary(item.salary.toString());
    setType(item.type);
    setPositionType(item.positionType || 'Developer');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
  };

  const handleSubmit = guard(async (e) => {
    e.preventDefault();
    if (!title.trim() || !salary || !type || !positionType) {
      toast.error('Please fill in all fields');
      return;
    }

    const parsedSalary = parseFloat(salary);
    if (isNaN(parsedSalary) || parsedSalary <= 0) {
      toast.error('Please enter a valid positive salary');
      return;
    }

    try {
      const payload = {
        position: title.trim(),
        type,
        salary: parsedSalary.toString(),
        positionType
      };

      if (editingItem) {
        // Edit mode
        const res = await updateDesignation(editingItem.id, payload);
        if (res.success) {
          setDesignations(prev => prev.map(item =>
            item.id === editingItem.id
              ? { ...item, title: title.trim(), salary: parsedSalary, type, positionType }
              : item
          ));
          toast.success('Designation updated successfully');
          closeModal();
        }
      } else {
        // Add mode
        const res = await addDesignation(payload);
        if (res.success && res.designation) {
          const newDes = {
            id: res.designation._id,
            title: res.designation.position,
            salary: parseFloat(res.designation.salary) || 0,
            type: res.designation.type,
            positionType: res.designation.positionType || 'Developer'
          };
          setDesignations(prev => [newDes, ...prev]);
          toast.success('Designation added successfully');
          closeModal();
        }
      }
    } catch (err) {
      console.error("handleSubmit error:", err);
      toast.error(err.response?.data?.message || 'Failed to save designation');
    }
  });

  const handleDelete = (id) => {
    const des = designations.find(d => d.id === id);
    confirm({
      title: "Delete Designation",
      message: `Are you sure you want to delete designation "${des?.title || 'this designation'}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteDesignation(id);
          if (res.success) {
            setDesignations(prev => prev.filter(item => item.id !== id));
            toast.success('Designation deleted successfully');
          }
        } catch (err) {
          console.error("handleDelete error:", err);
          toast.error(err.response?.data?.message || 'Failed to delete designation');
        }
      }
    });
  };

  // Currency formatter
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(val);
  };

  const filteredDesignations = designations.filter((designation) =>
    designation.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Designations</h2>
            <FrequentlyAccessedStar
              name="Roles"
              path="/admin/designations"
              icon="star"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">Manage positions, salaries, and employment levels across teams.</p>
        </div>
        {canEdit && (
          <button
            onClick={openAddModal}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
          >
            <Icon name="add_circle" size={18} />
            Add Designation
          </button>
        )}
      </div>

      {/* Search */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
        <div className="relative w-full lg:w-[320px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Designation..."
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
                  Position Title
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Position Type
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Type
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Salary
                </th>
                <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <tr>
                  <td
                    colSpan="6"
                    className="py-6 text-center text-sm text-on-surface-variant font-medium"
                  >
                    Loading designations...
                  </td>
                </tr>
              ) : filteredDesignations.length > 0 ? (
                filteredDesignations.map((item, index) => (
                  <tr
                    key={item.id}
                    className="hover:bg-surface-container-lowest/50 transition-colors"
                  >
                    <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant w-[70px]">
                      {index + 1}
                    </td>

                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-on-surface text-sm">
                        {item.title}
                      </div>
                    </td>

                    <td className="py-2.5 px-4">
                      <span className={`inline-block px-2 py-0.5 text-xs font-bold rounded-md ${
                        item.positionType === 'Co-Ordinator'
                          ? 'bg-purple-100 text-purple-700 border border-purple-200'
                          : 'bg-blue-100 text-blue-700 border border-blue-200'
                      }`}>
                        {item.positionType || 'Developer'}
                      </span>
                    </td>

                    <td className="py-2.5 px-4">
                      <div className="text-on-surface-variant text-sm">
                        {item.type}
                      </div>
                    </td>

                    <td className="py-2.5 px-4">
                      <span className="font-mono text-sm text-on-surface-variant">
                        {formatCurrency(item.salary)}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 text-center">
                      <div className="flex justify-center gap-1">
                        {canEdit && (
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Edit"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                        )}

                        {canDelete && (
                          <button
                            onClick={() => handleDelete(item.id)}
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
                    No designations defined yet. Click "Add Designation" to start.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pop-up modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
          {/* Backdrop overlay */}
          <div className="absolute inset-0 bg-black/50" onClick={closeModal} />

          {/* Modal Container */}
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface">
                {editingItem ? 'Edit Designation' : 'Add Designation'}
              </h3>
              <button
                onClick={closeModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">

                            {/* Position Type Dropdown */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="positionType">
                  Position Type <span className="text-primary">*</span>
                </label>
                <div className="relative">
                  <select
                    id="positionType"
                    value={positionType}
                    onChange={(e) => setPositionType(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm appearance-none cursor-pointer"
                  >
                    {POSITION_TYPES.map((pt) => (
                      <option key={pt} value={pt}>{pt}</option>
                    ))}
                  </select>
                  <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                </div>
              </div>

              {/* Position Title */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="title">
                  Position Title <span className="text-primary">*</span>
                </label>
                <input
                  id="title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. Senior Software Engineer"
                  required
                />
              </div>

              {/* Salary */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="salary">
                  Salary (INR / Month) <span className="text-primary">*</span>
                </label>
                <input
                  id="salary"
                  type="number"
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. 95000"
                  min="0"
                  required
                />
              </div>

              {/* Type Dropdown */}
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="type">
                  Type <span className="text-primary">*</span>
                </label>
                <div className="relative">
                  <select
                    id="type"
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm appearance-none cursor-pointer"
                  >
                    {DESIGNATION_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                </div>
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
                      <span>{editingItem ? 'Updating...' : 'Saving...'}</span>
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={18} />
                      <span>{editingItem ? 'Update' : 'Save'}</span>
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
}

export default Designations;
