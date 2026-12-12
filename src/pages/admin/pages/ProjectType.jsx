import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useSelector } from "react-redux";

import { useNavigate } from "react-router-dom";

import { useToast } from "../../../context/ToastContext";

import { useConfirmation } from "../../../context/ConfirmationContext";

import {
    getProjectTypes,
    addProjectType,
    updateProjectType,
    deleteProjectType
} from "../../../api/projectTypeService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

const ProjectType = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirmation();
    const user = useSelector((state) => state.auth.user);
    const { isSubmitting, guard } = useSubmitGuard();
    const canEdit = user?.role === 'admin' || !!user?.permissions?.projectTypes?.edit;
    const canDelete = user?.role === 'admin' || !!user?.permissions?.projectTypes?.delete;
    const [projectType, setProjectType] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [formData, setFormData] = useState({
        projectType: "",
        defaultChecklist: []
    });

    // Load project types from backend
    useEffect(() => {
        fetchProjectTypesList();
    }, []);

    const fetchProjectTypesList = async () => {
        try {
            setIsLoading(true);
            const res = await getProjectTypes();
            if (res.success && res.data) {
                const mapped = res.data.map(item => ({
                    id: item._id,
                    name: item.name,
                    defaultChecklist: Array.isArray(item.defaultChecklist) ? item.defaultChecklist : []
                }));
                setProjectType(mapped);
            }
        } catch (error) {
            console.error("fetchProjectTypesList error:", error);
            toast.error("Failed to load project types");
        } finally {
           setIsLoading(false);
        }
    };

    const openEditModal = (item) => {
        setEditingItem(item);
        setFormData({
            projectType: item.name,
            defaultChecklist: Array.isArray(item.defaultChecklist) ? item.defaultChecklist : []
        });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({
            projectType: "",
            defaultChecklist: []
        });
    };

    const handleAddChecklistItem = () => {
        setFormData(prev => ({
            ...prev,
            defaultChecklist: [
                ...prev.defaultChecklist,
                { title: "", type: "yes_no", required: true }
            ]
        }));
    };

    const handleRemoveChecklistItem = (index) => {
        setFormData(prev => ({
            ...prev,
            defaultChecklist: prev.defaultChecklist.filter((_, idx) => idx !== index)
        }));
    };

    const handleChecklistItemChange = (index, field, value) => {
        setFormData(prev => {
            const updated = prev.defaultChecklist.map((item, idx) =>
                idx === index ? { ...item, [field]: value } : item
            );
            return { ...prev, defaultChecklist: updated };
        });
    };

    const handleDelete = (id, name) => {
        confirm({
            title: "Delete Project Type",
            message: `Are you sure you want to delete the project Type "${name}"? This will permanently remove all associated project Types.`,
            confirmText: "Delete",
            type: "danger",
            onConfirm: async () => {
                try {
                    const res = await deleteProjectType(id);
                    if (res.success) {
                        setProjectType(prev => prev.filter((p) => p.id !== id));
                        toast.success("Project type deleted successfully");
                    }
                } catch (error) {
                    console.error("Delete project type error:", error);
                    toast.error(error.response?.data?.error || "Failed to delete project type");
                }
            }
        });
    };

    const handleSubmit = guard(async (e) => {
        e.preventDefault();
        const trimmedName = formData.projectType.trim();
        if (!trimmedName) return;

        const cleanedChecklist = formData.defaultChecklist
            .filter(item => item.title.trim() !== "")
            .map(item => ({ ...item, title: item.title.trim() }));

        try {
            if (editingItem) {
                // Edit mode — update the existing entry
                const res = await updateProjectType(editingItem.id, {
                    name: trimmedName,
                    defaultChecklist: cleanedChecklist
                });
                if (res.success && res.data) {
                    setProjectType(prev => prev.map((item) =>
                        item.id === editingItem.id ? {
                            ...item,
                            name: res.data.name,
                            defaultChecklist: res.data.defaultChecklist || cleanedChecklist
                        } : item
                    ));
                    toast.success("Project Type updated successfully");
                    closeModal();
                }
            } else {
                // Add mode — append a new entry
                const res = await addProjectType({
                    name: trimmedName,
                    defaultChecklist: cleanedChecklist
                });
                if (res.success && res.data) {
                    setProjectType(prev => [...prev, {
                        id: res.data._id,
                        name: res.data.name,
                        defaultChecklist: res.data.defaultChecklist || cleanedChecklist
                    }]);
                    toast.success("Project Type added successfully");
                    closeModal();
                }
            }
        } catch (error) {
            console.error("Submit project type error:", error);
            toast.error(error.response?.data?.error || "Failed to save project type");
        }
    });

    // Filter project type list
    const filteredProjectType = projectType.filter((projectType) => {
        const matchesSearch =
            projectType.name.toLowerCase().includes(searchTerm.toLowerCase());

        return matchesSearch;
    });

    return (
        <div className="space-y-6">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-headline-lg font-headline-lg text-on-surface">Project Types</h2>
                        <FrequentlyAccessedStar
                            name="Project Type"
                            path="/admin/project-types"
                            icon="widgets"
                            size={22}
                        />
                    </div>
                    <p className="text-body-md text-on-surface-variant mt-1">
                        Manage your Project Types.
                    </p>
                </div>
                {canEdit && (
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
                    >
                        <Icon name="add_circle" size={18} />
                        Add Project Type
                    </button>
                )}
            </div>

            {/* Search */}
            <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
                <div className="relative w-full lg:w-[320px] flex-shrink-0">
                    <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search by Type..."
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

            {/* Projects Type Table */}
            <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead>
                            <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                                    S.No.
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[200px]">
                                    Project Type
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                                    Default Live Checklist Points
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                                    Actions
                                </th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-outline-variant/20">
                            {isLoading ? (
                                <TableLoader
                                    colSpan={4}
                                    message="Loading project types..."
                                    subMessage="Fetching project categories and default checklists."
                                    icon="category"
                                />
                            ) : filteredProjectType.length > 0 ? (
                                filteredProjectType.map((projectType, index) => (
                                    <tr
                                        key={projectType.id}
                                        className="hover:bg-surface-container-lowest/50 transition-colors"
                                    >
                                        <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[70px]">
                                            {index + 1}
                                        </td>
                                        <td className="py-3 px-4 text-sm font-bold text-on-surface">
                                            {projectType.name}
                                        </td>
                                        <td className="py-3 px-4 text-xs text-on-surface-variant">
                                            <div className="flex flex-wrap gap-1.5">
                                                {(projectType.defaultChecklist || DEFAULT_CHECKLIST_ITEMS).map((item, idx) => (
                                                    <span key={idx} className="px-2.5 py-1 bg-surface-container-low rounded-lg border border-outline-variant/30 text-on-surface font-semibold text-[11px] inline-flex items-center gap-1">
                                                        <Icon name={item.type === 'url' ? 'link' : 'check_circle'} size={13} className="text-primary" />
                                                        <span>{item.title}</span>
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-center w-[150px]">
                                            <div className="flex justify-center gap-1">
                                                {canEdit && (
                                                    <button
                                                        onClick={() => openEditModal(projectType)}
                                                        className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                        title="Edit Project Type & Default Checklist"
                                                    >
                                                        <Icon name="edit" size={18} />
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button
                                                        onClick={() => handleDelete(projectType.id, projectType.name)}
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
                                        colSpan="4"
                                        className="py-12 text-center text-sm text-on-surface-variant font-medium"
                                    >
                                        No project types found. Click "Add Project Type" to start.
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
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-[620px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
                        <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
                            <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                                <Icon name={editingItem ? "edit_document" : "add_box"} size={22} className="text-primary" />
                                {editingItem ? "Edit Project Type" : "Add Project Type"}
                            </h3>
                            <button
                                onClick={closeModal}
                                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
                            >
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
                            {/* Project Type Name */}
                            <div className="space-y-1">
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="projectType">
                                    Project Type Name <span className="text-primary">*</span>
                                </label>
                                <input
                                    id="projectType"
                                    type="text"
                                    value={formData.projectType}
                                    onChange={(e) => setFormData({ ...formData, projectType: e.target.value })}
                                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                    placeholder="e.g. Web Development"
                                    required
                                />
                            </div>

                            {/* Default Checklist items section */}
                            <div className="space-y-3 pt-2 border-t border-outline-variant/20">
                                <div className="flex justify-between items-center">
                                    <div>
                                        <h4 className="font-bold text-sm text-on-surface">Default Live Launch Checklist Points</h4>
                                        <p className="text-xs text-on-surface-variant">These points will automatically apply to projects of this type.</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleAddChecklistItem}
                                        className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                        <Icon name="add" size={16} />
                                        Add Point
                                    </button>
                                </div>

                                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1 custom-scrollbar">
                                    {formData.defaultChecklist.map((item, idx) => (
                                        <div key={idx} className="flex items-center gap-2 bg-surface-container-low p-2 rounded-lg border border-outline-variant/20">
                                            <input
                                                type="text"
                                                value={item.title}
                                                onChange={(e) => handleChecklistItemChange(idx, "title", e.target.value)}
                                                placeholder="Checklist Point Title (e.g. Website link)"
                                                className="flex-1 px-3 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                                                required
                                            />
                                            <select
                                                value={item.type}
                                                onChange={(e) => handleChecklistItemChange(idx, "type", e.target.value)}
                                                className="px-2 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                                            >
                                                <option value="url">URL Link Input</option>
                                                <option value="yes_no">Yes / No Select</option>
                                            </select>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveChecklistItem(idx)}
                                                className="p-1 text-error hover:bg-error/10 rounded cursor-pointer transition-colors"
                                                title="Remove Point"
                                            >
                                                <Icon name="delete" size={16} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Submit Buttons */}
                            <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20 flex-shrink-0">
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

export default ProjectType;