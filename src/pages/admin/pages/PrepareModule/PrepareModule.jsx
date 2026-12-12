import Icon from '../../../../components/Icon';
import FrequentlyAccessedStar from '../../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useSelector } from "react-redux";

import { useToast } from "../../../../context/ToastContext";

import { useConfirmation } from "../../../../context/ConfirmationContext";

import { getProjectTypes } from "../../../../api/projectTypeService";

import { getPrepareModule, savePrepareModule } from "../../../../api/prepareModuleService";

import RechtextEditor from "./Rechtext";
import useSubmitGuard from "../../../../hooks/useSubmitGuard";



const PrepareModule = () => {
    const toast = useToast();
    const confirm = useConfirmation();
    const user = useSelector((state) => state.auth.user);
    const canEdit = user?.role === 'admin' || !!user?.permissions?.module?.edit;
    const canDelete = user?.role === 'admin' || !!user?.permissions?.module?.delete;

    const { isSubmitting: isModuleSaving, guard: guardModule } = useSubmitGuard();
    const { isSubmitting: isSubmoduleSaving, guard: guardSubmodule } = useSubmitGuard();

    // Data lists
    const [projectTypes, setProjectTypes] = useState([]);
    const [selectedProjectTypeId, setSelectedProjectTypeId] = useState("");
    const [modules, setModules] = useState([]);
    const [selectedModuleId, setSelectedModuleId] = useState("");
    const [submodules, setSubmodules] = useState([]);
    const [isLoading, setIsLoading] = useState(false);

    // Module Modals/Form State
    const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
    const [editingModule, setEditingModule] = useState(null);
    const [moduleFormName, setModuleFormName] = useState("");

    // Submodule Modals/Form State
    const [isSubmoduleModalOpen, setIsSubmoduleModalOpen] = useState(false);
    const [editingSubmodule, setEditingSubmodule] = useState(null);
    const [subName, setSubName] = useState("");
    const [description, setDescription] = useState("");
    const [richTextDescription, setRichTextDescription] = useState("");

    // Load Project Types on mount
    useEffect(() => {
        const fetchTypes = async () => {
            try {
                const res = await getProjectTypes();
                if (res.success && res.data) {
                    const mapped = res.data.map(item => ({
                        id: item._id,
                        name: item.name
                    }));
                    setProjectTypes(mapped);
                }
            } catch (e) {
                console.error("Error fetching project types in PrepareModule:", e);
            }
        };
        fetchTypes();
    }, []);

    // Load Modules and Submodules from backend when selectedProjectTypeId changes
    useEffect(() => {
        if (!selectedProjectTypeId) return;

        const fetchTemplates = async () => {
            try {
                setIsLoading(true);
                const res = await getPrepareModule(selectedProjectTypeId);
                if (res.success && res.data) {
                    const dbDoc = res.data;
                    const dbModules = [];
                    const dbSubmodules = [];
                    let moduleCounter = 1;
                    let submoduleCounter = 1;

                    if (dbDoc.modules) {
                        dbDoc.modules.forEach(mod => {
                            const modId = moduleCounter++;
                            dbModules.push({
                                id: modId,
                                projectTypeId: selectedProjectTypeId,
                                name: mod.name
                            });

                            if (mod.submodules) {
                                mod.submodules.forEach(sub => {
                                    dbSubmodules.push({
                                        id: submoduleCounter++,
                                        prepModuleId: modId,
                                        projectTypeId: selectedProjectTypeId,
                                        name: sub.name,
                                        description: sub.description || "",
                                        richTextDescription: sub.richTextDescription || ""
                                    });
                                });
                            }
                        });
                    }

                    setModules(dbModules);
                    setSubmodules(dbSubmodules);
                } else {
                    // No template document in database for this project type. Set states to empty list.
                    setModules([]);
                    setSubmodules([]);
                }
            } catch (e) {
                console.error("Error fetching prepare modules from backend:", e);
                toast.error("Failed to load module templates");
                setModules([]);
                setSubmodules([]);
            } finally {
                setIsLoading(false);
            }
        };
        fetchTemplates();
    }, [selectedProjectTypeId]);

    // Filtered modules for current project type
    const filteredModules = modules.filter(
        (m) => String(m.projectTypeId) === String(selectedProjectTypeId)
    );

    // Auto-select first module when project type changes
    useEffect(() => {
        if (filteredModules.length > 0) {
            setSelectedModuleId(filteredModules[0].id.toString());
        } else {
            setSelectedModuleId("");
        }
    }, [selectedProjectTypeId, modules]);

    // Filtered submodules for current selected module
    const filteredSubmodules = submodules.filter(
        (s) => s.prepModuleId === parseInt(selectedModuleId)
    );

    // Helper to save current state to backend DB
    const saveToDatabase = async (updatedModules, updatedSubmodules) => {
        try {
            const projectType = projectTypes.find(t => String(t.id) === String(selectedProjectTypeId));
            const projectName = projectType ? projectType.name : "Template";

            // Map flat list to nested structure for backend schema
            const mappedModules = updatedModules.map(m => ({
                name: m.name,
                submodules: updatedSubmodules.filter(s => s.prepModuleId === m.id).map(s => ({
                    name: s.name,
                    description: s.description || "",
                    richTextDescription: s.richTextDescription || ""
                }))
            }));

            await savePrepareModule({
                projectTypeId: selectedProjectTypeId,
                projectName,
                modules: mappedModules
            });
        } catch (error) {
            console.error("Error saving prepare modules to backend:", error);
            toast.error(error.response?.data?.message || "Failed to save template changes to server");
        }
    };

    // --- MODULE HANDLERS ---
    const openAddModuleModal = () => {
        setEditingModule(null);
        setModuleFormName("");
        setIsModuleModalOpen(true);
    };

    const openEditModuleModal = (e, moduleItem) => {
        e.stopPropagation(); // Avoid selecting module
        setEditingModule(moduleItem);
        setModuleFormName(moduleItem.name);
        setIsModuleModalOpen(true);
    };

    const closeModuleModal = () => {
        setIsModuleModalOpen(false);
        setEditingModule(null);
        setModuleFormName("");
    };

    const handleModuleSubmit = guardModule(async (e) => {
        e.preventDefault();
        if (!moduleFormName.trim()) {
            toast.error("Module name is required");
            return;
        }

        let updatedModules = [];
        if (editingModule) {
            updatedModules = modules.map((m) =>
                m.id === editingModule.id ? { ...m, name: moduleFormName.trim() } : m
            );
            toast.success("Module updated successfully");
        } else {
            const newId = modules.length > 0 ? Math.max(...modules.map((m) => m.id)) + 1 : 1;
            const newModule = {
                id: newId,
                projectTypeId: /^\d+$/.test(selectedProjectTypeId) ? parseInt(selectedProjectTypeId) : selectedProjectTypeId,
                name: moduleFormName.trim()
            };
            updatedModules = [...modules, newModule];
            toast.success("Module added successfully");
            setSelectedModuleId(newId.toString());
        }

        setModules(updatedModules);
        closeModuleModal();
        await saveToDatabase(updatedModules, submodules);
    });

    const handleModuleDelete = (e, moduleItem) => {
        e.stopPropagation();
        confirm({
            title: "Delete Module Template",
            message: `Are you sure you want to delete the module "${moduleItem.name}"? This will also remove all its template submodules.`,
            confirmText: "Delete",
            type: "danger",
            onConfirm: async () => {
                // Delete module
                const updatedModules = modules.filter((m) => m.id !== moduleItem.id);
                setModules(updatedModules);

                // Delete associated submodules
                const updatedSubmodules = submodules.filter((s) => s.prepModuleId !== moduleItem.id);
                setSubmodules(updatedSubmodules);

                toast.success("Module template deleted successfully");
                if (selectedModuleId === moduleItem.id.toString()) {
                    setSelectedModuleId("");
                }

                await saveToDatabase(updatedModules, updatedSubmodules);
            }
        });
    };

    // --- SUBMODULE HANDLERS ---
    const openAddSubmoduleModal = () => {
        setEditingSubmodule(null);
        setSubName("");
        setDescription("");
        setRichTextDescription("");
        setIsSubmoduleModalOpen(true);
    };

    const openEditSubmoduleModal = (sub) => {
        setEditingSubmodule(sub);
        setSubName(sub.name);
        setDescription(sub.description || "");
        setRichTextDescription(sub.richTextDescription || "");
        setIsSubmoduleModalOpen(true);
    };

    const closeSubmoduleModal = () => {
        setIsSubmoduleModalOpen(false);
        setEditingSubmodule(null);
        setSubName("");
        setDescription("");
        setRichTextDescription("");
    };

    const handleSubmoduleSubmit = guardSubmodule(async (e) => {
        e.preventDefault();
        if (!subName.trim()) {
            toast.error("Submodule name is required");
            return;
        }

        if (!description.trim()) {
            toast.error("Description is required");
            return;
        }

        let updatedSubmodules = [];
        if (editingSubmodule) {
            updatedSubmodules = submodules.map((s) =>
                s.id === editingSubmodule.id
                    ? {
                        ...s,
                        name: subName.trim(),
                        description: description.trim(),
                        richTextDescription,
                    }
                    : s
            );
            toast.success("Submodule template updated successfully");
        } else {
            const newId = submodules.length > 0 ? Math.max(...submodules.map((s) => s.id)) + 1 : 1;
            const newSub = {
                id: newId,
                prepModuleId: parseInt(selectedModuleId),
                projectTypeId: /^\d+$/.test(selectedProjectTypeId) ? parseInt(selectedProjectTypeId) : selectedProjectTypeId,
                name: subName.trim(),
                description: description.trim(),
                richTextDescription,
            };
            updatedSubmodules = [...submodules, newSub];
            toast.success("Submodule template created successfully");
        }

        setSubmodules(updatedSubmodules);
        closeSubmoduleModal();
        await saveToDatabase(modules, updatedSubmodules);
    });

    const handleSubmoduleDelete = (subId, name) => {
        confirm({
            title: "Delete Submodule Template",
            message: `Are you sure you want to delete the submodule template "${name}"?`,
            confirmText: "Delete",
            type: "danger",
            onConfirm: async () => {
                const updated = submodules.filter((s) => s.id !== subId);
                setSubmodules(updated);
                toast.success("Submodule template deleted successfully");
                await saveToDatabase(modules, updated);
            }
        });
    };

    return (
        <div className="space-y-6">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-headline-lg font-headline-lg text-on-surface">Prepare Module templates</h2>
                        <FrequentlyAccessedStar
                            name="Module"
                            path="/admin/prepare-modules"
                            icon="folder"
                            size={22}
                        />
                    </div>
                    <p className="text-body-md text-on-surface-variant mt-1">
                        Pre-configure module and submodule templates by Project Type.
                    </p>
                </div>
            </div>

            {/* Project Type Select */}
            <div className="bg-white p-6 rounded-lg shadow-sm border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 w-full sm:w-auto">
                    <Icon name="category" size={24} className="text-primary  pointer-events-none" />
                    <div className="space-y-1 w-full sm:w-[300px]">
                        <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                            Select Project Type
                        </label>
                        <div className="relative">
                            <select
                                value={selectedProjectTypeId}
                                onChange={(e) => setSelectedProjectTypeId(e.target.value)}
                                className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg px-4 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary appearance-none cursor-pointer"
                            >
                                <option value="" disabled>Choose a Project Type...</option>
                                {projectTypes.map((type) => (
                                    <option key={type.id} value={type.id}>
                                        {type.name}
                                    </option>
                                ))}
                            </select>
                            <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                        </div>
                    </div>
                </div>
                {projectTypes.length === 0 && (
                    <p className="text-sm text-error font-medium flex items-center gap-1.5">
                        <Icon name="warning" size={18} />
                        No Project Types found. Go to "Project Type" settings first.
                    </p>
                )}
            </div>

            {selectedProjectTypeId && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left Panel: Modules List */}
                    <div className="lg:col-span-4 bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden flex flex-col h-[600px]">
                        <div className="p-4 border-b border-outline-variant/20 flex justify-between items-center bg-surface-container/20">
                            <span className="font-bold text-sm text-on-surface uppercase tracking-wider">
                                Modules ({filteredModules.length})
                            </span>
                            {canEdit && (
                                <button
                                    onClick={openAddModuleModal}
                                    className="px-3.5 py-1.5 bg-primary text-white rounded-lg font-bold text-xs shadow-md shadow-primary/10 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5"
                                    title="Add Module"
                                >
                                    <Icon name="add_circle" size={16} />
                                    Add Module
                                </button>
                            )}
                        </div>

                        <div className="overflow-y-auto flex-1 p-2 space-y-1">
                            {filteredModules.length > 0 ? (
                                filteredModules.map((m) => {
                                    const isSelected = selectedModuleId === m.id.toString();
                                    return (
                                        <div
                                            key={m.id}
                                            onClick={() => setSelectedModuleId(m.id.toString())}
                                            className={`p-3 rounded-lg flex justify-between items-center cursor-pointer transition-all border group ${isSelected
                                                ? "bg-primary/5 border-primary text-primary font-bold shadow-sm"
                                                : "bg-transparent border-transparent text-on-surface hover:bg-surface-container-low/50"
                                                }`}
                                        >
                                            <span className="text-sm truncate max-w-[200px]">{m.name}</span>
                                            <div className={`flex gap-0.5 items-center transition-opacity ${isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                                                {canEdit && (
                                                    <button
                                                        onClick={(e) => openEditModuleModal(e, m)}
                                                        className="p-1 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded transition-colors"
                                                        title="Edit Module"
                                                    >
                                                        <Icon name="edit" size={16} />
                                                    </button>
                                                )}
                                                {canDelete && (
                                                    <button
                                                        onClick={(e) => handleModuleDelete(e, m)}
                                                        className="p-1 text-on-surface-variant hover:text-error hover:bg-surface-container rounded transition-colors"
                                                        title="Delete Module"
                                                    >
                                                        <Icon name="delete" size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <div className="text-center py-12 text-sm text-on-surface-variant/80 font-medium">
                                    No Modules added.
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Panel: Submodules Table */}
                    <div className="lg:col-span-8 bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden flex flex-col h-[600px]">
                        <div className="p-4 border-b border-outline-variant/20 flex justify-between items-center bg-surface-container/20">
                            <span className="font-bold text-sm text-on-surface uppercase tracking-wider">
                                Sub-Modules ({filteredSubmodules.length})
                            </span>
                            {canEdit && selectedModuleId && (
                                <button
                                    onClick={openAddSubmoduleModal}
                                    className="px-4 py-1.5 bg-primary text-white rounded-lg font-bold text-xs shadow-md shadow-primary/10 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5"
                                >
                                    <Icon name="add_circle" size={16} />
                                    Add Sub-Module
                                </button>
                            )}
                        </div>

                        <div className="overflow-auto flex-1">
                            {!selectedModuleId ? (
                                <div className="flex flex-col items-center justify-center h-full text-on-surface-variant/70 gap-2 p-6">
                                    <Icon name="folder_open" size={48} className="text-on-surface-variant/30" />
                                    <p className="text-sm font-medium">
                                        Select a module from the left list to manage its submodule templates.
                                    </p>
                                </div>
                            ) : (
                                <table className="w-full text-left border-collapse min-w-[700px]">
                                    <thead>
                                        <tr className="bg-surface-container/20 border-b border-outline-variant/20">
                                            {/* <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                                                S.No.
                                            </th> */}
                                            <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                                                Sub-Module Name
                                            </th>
                                            <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider max-w-[200px]">
                                                Description
                                            </th>
                                            <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[110px]">
                                                Actions
                                            </th>
                                        </tr>
                                    </thead>

                                    <tbody className="divide-y divide-outline-variant/20">
                                        {isLoading ? (
                                            <TableLoader
                                                colSpan={3}
                                                message="Loading submodule templates..."
                                                subMessage="Fetching template data from database."
                                                icon="auto_stories"
                                            />
                                        ) : filteredSubmodules.length > 0 ? (
                                            filteredSubmodules.map((sub, index) => {

                                                return (
                                                    <tr key={sub.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                                                        {/* <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant">
                                                            {index + 1}
                                                        </td> */}
                                                        <td className="py-3 px-4 text-sm font-semibold text-on-surface">
                                                            {sub.name}
                                                        </td>
                                                        <td className="py-3 px-4 text-xs text-on-surface-variant/80 max-w-[200px]" title={sub.description}>
                                                            {sub.description || "—"}
                                                        </td>
                                                        <td className="py-3 px-4 text-center">
                                                            <div className="flex justify-center gap-1">
                                                                {canEdit && (
                                                                    <button
                                                                        onClick={() => openEditSubmoduleModal(sub)}
                                                                        className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                                        title="Edit Sub-Module"
                                                                    >
                                                                        <Icon name="edit" size={18} />
                                                                    </button>
                                                                )}
                                                                {canDelete && (
                                                                    <button
                                                                        onClick={() => handleSubmoduleDelete(sub.id, sub.name)}
                                                                        className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                                        title="Delete Sub-Module"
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
                                                <td colSpan="5" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                                                    No Sub-Module templates found. Click "Add Sub-Module" to start.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* --- MODULE MODAL --- */}
            {isModuleModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeModuleModal} />
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-[400px] overflow-hidden relative z-10 border border-outline-variant/30">
                        <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
                            <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                                <Icon name={editingModule ? "edit_document" : "folder"} size={22} className="text-primary" />
                                {editingModule ? "Edit Module Template" : "Add Module Template"}
                            </h3>
                            <button onClick={closeModuleModal} className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center">
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleModuleSubmit} className="p-6 space-y-4">
                            <div className="space-y-1">
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="moduleName">Module Name <span className="text-primary">*</span></label>
                                <input
                                    id="moduleName"
                                    type="text"
                                    value={moduleFormName}
                                    onChange={(e) => setModuleFormName(e.target.value)}
                                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                    placeholder="e.g. Core System API"
                                    required
                                />
                            </div>

                            <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                                <button type="button" onClick={closeModuleModal} className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer">Cancel</button>
                                <button
                                    type="submit"
                                    disabled={isModuleSaving}
                                    className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isModuleSaving ? (
                                        <>
                                            <Icon name="sync" size={18} className="animate-spin" />
                                            <span>{editingModule ? "Updating..." : "Saving..."}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Icon name="save" size={18} />
                                            <span>{editingModule ? "Update" : "Save"}</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* --- SUBMODULE MODAL --- */}
            {isSubmoduleModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeSubmoduleModal} />
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-[1000px] max-h-[92vh] flex flex-col relative z-10 border border-outline-variant/30 overflow-hidden">
                        <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent shrink-0">
                            <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                                <Icon name={editingSubmodule ? "edit_document" : "playlist_add"} size={22} className="text-primary" />
                                {editingSubmodule ? "Edit Sub-Module Template" : "Add Sub-Module Template"}
                            </h3>
                            <button onClick={closeSubmoduleModal} className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center">
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmoduleSubmit} className="flex flex-col p-6 overflow-y-auto md:overflow-hidden">
                            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 items-start">
                                <div className="space-y-4">
                                    <div className="space-y-1">
                                        <label className="font-semibold text-sm text-[#4b5563]" htmlFor="subName">Sub-Module Name <span className="text-primary">*</span></label>
                                        <input
                                            id="subName"
                                            type="text"
                                            value={subName}
                                            onChange={(e) => setSubName(e.target.value)}
                                            className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                            placeholder="e.g. Design Wireframes"
                                            required
                                        />
                                    </div>

                                    <div className="space-y-1">
                                        <label className="font-semibold text-sm text-[#4b5563]" htmlFor="description">Description <span className="text-primary">*</span></label>
                                        <textarea
                                            id="description"
                                            value={description}
                                            onChange={(e) => setDescription(e.target.value)}
                                            rows="7"
                                            className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm resize-none"
                                            placeholder="Provide Sub-Module template description..."
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="min-w-0 flex flex-col space-y-1">
                                    <label className="font-semibold text-sm text-[#4b5563]">Rich Text Description</label>
                                    <RechtextEditor
                                        value={richTextDescription}
                                        onChange={setRichTextDescription}
                                        placeholder="Provide Sub-Module template description..."
                                        minHeight={200}
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 border-t border-outline-variant/20 pt-4 mt-4 shrink-0">
                                <button type="button" onClick={closeSubmoduleModal} className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer">Cancel</button>
                                <button
                                    type="submit"
                                    disabled={isSubmoduleSaving}
                                    className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isSubmoduleSaving ? (
                                        <>
                                            <Icon name="sync" size={18} className="animate-spin" />
                                            <span>{editingSubmodule ? "Updating..." : "Saving..."}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Icon name="save" size={18} />
                                            <span>{editingSubmodule ? "Update" : "Save"}</span>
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

export default PrepareModule;
