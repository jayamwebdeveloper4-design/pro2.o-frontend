import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useSelector } from "react-redux";

import { useNavigate } from "react-router-dom";

import { useToast } from "../../../context/ToastContext";

import { useConfirmation } from "../../../context/ConfirmationContext";

import {
    getTechnologies,
    addTechnology,
    updateTechnology,
    deleteTechnology
} from "../../../api/technologyService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

const Technologies = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirmation();
    const user = useSelector((state) => state.auth.user);
    const { isSubmitting, guard } = useSubmitGuard();
    const canEdit = user?.role === 'admin' || !!user?.permissions?.techStack?.edit;
    const canDelete = user?.role === 'admin' || !!user?.permissions?.techStack?.delete;
    const [technologies, setTechnologies] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [formData, setFormData] = useState({
        technology: ""
    });

    useEffect(() => {
        fetchTechnologiesList();
    }, []);

    const fetchTechnologiesList = async () => {
        try {
            setIsLoading(true);
            const res = await getTechnologies();
            if (res.success) {
                const mapped = res.technologies.map(t => ({
                    id: t._id,
                    name: t.name
                }));
                setTechnologies(mapped);
            }
        } catch (error) {
            console.error("fetchTechnologiesList error:", error);
            toast.error("Failed to load technologies");
        } finally {
            setIsLoading(false);
        }
    };

    const openEditModal = (item) => {
        setEditingItem(item);
        setFormData({ technology: item.name });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({ technology: "" });
    };

    const handleDelete = (id, name) => {
        confirm({
            title: "Delete Technology",
            message: `Are you sure you want to delete the technology "${name}"? This will permanently remove it.`,
            confirmText: "Delete",
            type: "danger",
            onConfirm: async () => {
                try {
                    const res = await deleteTechnology(id);
                    if (res.success) {
                        setTechnologies(prev => prev.filter((t) => t.id !== id));
                        toast.success("Technology deleted successfully");
                    }
                } catch (error) {
                    console.error("Delete technology error:", error);
                    toast.error(error.response?.data?.message || "Failed to delete technology");
                }
            }
        });
    };

    const handleSubmit = guard(async (e) => {
        e.preventDefault();
        const trimmedName = formData.technology.trim();
        if (!trimmedName) return;

        try {
            if (editingItem) {
                // Edit mode — update the existing entry
                const res = await updateTechnology(editingItem.id, { name: trimmedName });
                if (res.success) {
                    setTechnologies(prev => prev.map((item) =>
                        item.id === editingItem.id ? { ...item, name: trimmedName } : item
                    ));
                    toast.success("Technology updated successfully");
                    closeModal();
                }
            } else {
                // Add mode — append a new entry
                const res = await addTechnology({ name: trimmedName });
                if (res.success && res.data) {
                    const newTech = { id: res.data._id, name: res.data.name };
                    setTechnologies(prev => [newTech, ...prev]);
                    toast.success("Technology added successfully");
                    closeModal();
                }
            }
        } catch (error) {
            console.error("Save technology error:", error);
            toast.error(error.response?.data?.message || "Failed to save technology");
        }
    });

    // Filter technologies list
    const filteredTechnologies = technologies.filter((t) =>
        t.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-6">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-headline-lg font-headline-lg text-on-surface">Technologies</h2>
                        <FrequentlyAccessedStar
                            name="Tech Stack"
                            path="/admin/technologies"
                            icon="code"
                            size={22}
                        />
                    </div>
                    <p className="text-body-md text-on-surface-variant mt-1">
                        Manage your Technologies.
                    </p>
                </div>
                {canEdit && (
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
                    >
                        <Icon name="add_circle" size={18} />
                        Add Technology
                    </button>
                )}
            </div>

            {/* Search */}
            <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
                <div className="relative w-full lg:w-[320px] flex-shrink-0">
                    <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search by Technology..."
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

            {/* Technologies Table */}
            <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead>
                            <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                                    S.No.
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                                    Technology Name
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                                    Actions
                                </th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-outline-variant/20">
                            {isLoading ? (
                                <TableLoader
                                    colSpan={3}
                                    message="Loading technologies..."
                                    subMessage="Fetching tech stacks and skills list."
                                    icon="code"
                                />
                            ) : filteredTechnologies.length > 0 ? (
                                filteredTechnologies.map((tech, index) => {
                                    return (
                                        <tr
                                            key={tech.id}
                                            className="hover:bg-surface-container-lowest/50 transition-colors"
                                        >
                                            <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[70px]">
                                                {index + 1}
                                            </td>
                                            <td className="py-3 px-4">
                                                {tech.name}
                                            </td>
                                            <td className="py-3 px-4 text-center w-[150px]">
                                                <div className="flex justify-center gap-1">
                                                    {canEdit && (
                                                        <button
                                                            onClick={() => openEditModal(tech)}
                                                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                            title="Edit Technology"
                                                        >
                                                            <Icon name="edit" size={18} />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button
                                                            onClick={() => handleDelete(tech.id, tech.name)}
                                                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                            title="Delete"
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
                                        colSpan="3"
                                        className="py-12 text-center text-sm text-on-surface-variant font-medium"
                                    >
                                        No technologies found. Click "Add Technology" to start.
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
                                <Icon name={editingItem ? "edit_document" : "stars"} size={22} className="text-primary" />
                                {editingItem ? "Edit Technology" : "Add Technology"}
                            </h3>
                            <button
                                onClick={closeModal}
                                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
                            >
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div className="space-y-1">
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="technologyName">
                                    Technology Name <span className="text-primary">*</span>
                                </label>
                                <input
                                    id="technologyName"
                                    type="text"
                                    value={formData.technology}
                                    onChange={(e) => setFormData({ ...formData, technology: e.target.value })}
                                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                    placeholder="e.g. React"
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

export default Technologies;
