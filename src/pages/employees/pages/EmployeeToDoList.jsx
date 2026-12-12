import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useToast } from "../../../context/ToastContext";

import { useConfirmation } from "../../../context/ConfirmationContext";

import { getTodos, addTodo, updateTodo, deleteTodo } from "../../../api/todoService";

import { getEditAccesses } from "../../../api/editAccessService";


/**
 * EmployeeToDoList
 *
 * Employee-facing To-Do list page.
 * Add / Edit buttons are shown only when the admin has granted
 * canAdd / canEdit access for the "To-Do" entry in Edit Access settings.
 */
const EmployeeToDoList = () => {
    const toast = useToast();
    const confirm = useConfirmation();
    const [todos, setTodos] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [formData, setFormData] = useState({ todoDescription: "" });
    const [isLoading, setIsLoading] = useState(false);

    // Edit-access flags
    const [canAdd, setCanAdd] = useState(false);
    const [canEdit, setCanEdit] = useState(false);
    const [accessLoaded, setAccessLoaded] = useState(false);

    // Fetch edit-access settings once on mount
    useEffect(() => {
        const fetchAccess = async () => {
            try {
                const res = await getEditAccesses();
                if (res.success && Array.isArray(res.editAccesses)) {
                    // Look for the "To-Do" entry (case-insensitive match)
                    const todoAccess = res.editAccesses.find(
                        (a) => a.name?.toLowerCase().includes("to-do") ||
                               a.name?.toLowerCase().includes("todo")
                    );
                    if (todoAccess) {
                        setCanAdd(todoAccess.canAdd ?? false);
                        setCanEdit(todoAccess.canEdit ?? false);
                    }
                }
            } catch (err) {
                console.error("Failed to fetch edit access:", err);
            } finally {
                setAccessLoaded(true);
            }
        };
        fetchAccess();
    }, []);

    useEffect(() => {
        fetchToDoList();
    }, []);

    const fetchToDoList = async () => {
        try {
            setIsLoading(true);
            const res = await getTodos();
            if (res.success) {
                const mapped = res.todos.map(t => ({
                    id: t._id,
                    todoDescription: t.todoDescription
                }));
                setTodos(mapped);
            }
        } catch (error) {
            console.error("fetchToDoList error:", error);
            toast.error("Failed to load To-Do list");
        } finally {
            setIsLoading(false);
        }
    };

    const openAddModal = () => {
        setEditingItem(null);
        setFormData({ todoDescription: "" });
        setIsModalOpen(true);
    };

    const openEditModal = (item) => {
        setEditingItem(item);
        setFormData({ todoDescription: item.todoDescription });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({ todoDescription: "" });
    };

    const handleDelete = async (id, descriptionText) => {
        const truncatedText = descriptionText.length > 30
            ? descriptionText.substring(0, 30) + "..."
            : descriptionText;
        confirm({
            title: "Delete To-Do Item",
            message: `Are you sure you want to delete the to-do item "${truncatedText}"?`,
            confirmText: "Delete",
            type: "danger",
            onConfirm: async () => {
                try {
                    const res = await deleteTodo(id);
                    if (res.success) {
                        setTodos(prev => prev.filter((t) => t.id !== id));
                        toast.success("To-Do item deleted successfully");
                    }
                } catch (error) {
                    console.error("Delete To-Do item error:", error);
                    toast.error(error.response?.data?.message || "Failed to delete To-Do item");
                }
            }
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmedDesc = formData.todoDescription.trim();
        if (!trimmedDesc) {
            toast.error("Please enter a description");
            return;
        }

        let updatedTodos = [];
        try {
            if (editingItem) {
                const res = await updateTodo(editingItem.id, { todoDescription: trimmedDesc });
                if (res.success) {
                    updatedTodos = todos.map((item) =>
                        item.id === editingItem.id
                            ? { ...item, todoDescription: trimmedDesc }
                            : item
                    );
                    toast.success("To-Do item updated successfully");
                }
            } else {
                const res = await addTodo({ todoDescription: trimmedDesc });
                if (res.success) {
                    const newTodo = {
                        id: res.data._id,
                        todoDescription: trimmedDesc
                    };
                    updatedTodos = [newTodo, ...todos];
                    toast.success("To-Do item added successfully");
                }
            }
        } catch (error) {
            console.error("To-Do submit error:", error);
            toast.error(error.response?.data?.message || "Failed to save To-Do item");
            return;
        }

        setTodos(updatedTodos);
        closeModal();
    };

    const filteredTodos = todos.filter((todo) =>
        todo.todoDescription.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-headline-lg font-headline-lg text-on-surface">To-Do List</h2>
                        <FrequentlyAccessedStar
                            name="To-do List"
                            path="/employees/todo"
                            icon="list"
                            size={22}
                        />
                    </div>
                    <p className="text-body-md text-on-surface-variant mt-1">
                        View project to-do items.
                        {!accessLoaded
                            ? ""
                            : !canAdd && !canEdit
                            ? " (Read-only — contact admin for edit access)"
                            : ""}
                    </p>
                </div>

                {/* Add button — only visible when canAdd is granted */}
                {accessLoaded && canAdd && (
                    <button
                        onClick={openAddModal}
                        className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
                    >
                        <Icon name="add_circle" size={18} />
                        Add To-Do Item
                    </button>
                )}
            </div>

            {/* Access info banner when fully read-only */}
            {accessLoaded && !canAdd && !canEdit && (
                <div className="flex items-center gap-3 p-3.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs text-on-surface-variant">
                    <Icon name="lock" size={18} className="text-on-surface-variant/60 flex-shrink-0" />
                    <span className="font-medium">
                        You have read-only access to the To-Do list. Ask your admin to grant Add or Edit permissions.
                    </span>
                </div>
            )}

            {/* Search */}
            <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
                <div className="relative w-full lg:w-[320px] flex-shrink-0">
                    <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search To-Do items..."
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

            {/* Table */}
            <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[500px]">
                        <thead>
                            <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[80px]">
                                    S.No.
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                                    To-Do Description
                                </th>
                                {/* Actions column only shown when any access is granted */}
                                {accessLoaded && (canEdit) && (
                                    <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                                        Actions
                                    </th>
                                )}
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-outline-variant/20">
                            {isLoading ? (
                                <TableLoader
                                    colSpan={accessLoaded && canEdit ? 3 : 2}
                                    message="Loading To-Do items..."
                                    subMessage="Fetching your personal checklist."
                                    icon="checklist"
                                />
                            ) : filteredTodos.length > 0 ? (
                                filteredTodos.map((todo, index) => (
                                    <tr
                                        key={todo.id}
                                        className="hover:bg-surface-container-lowest/50 transition-colors"
                                    >
                                        <td className="py-3.5 px-4 text-sm font-semibold text-on-surface-variant">
                                            {index + 1}
                                        </td>
                                        <td className="py-3.5 px-4 text-sm font-medium text-on-surface leading-relaxed">
                                            {todo.todoDescription}
                                        </td>
                                        {/* Edit/Delete only when canEdit is granted */}
                                        {accessLoaded && canEdit && (
                                            <td className="py-3.5 px-4 text-center">
                                                <div className="flex justify-center gap-1">
                                                    <button
                                                        onClick={() => openEditModal(todo)}
                                                        className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                        title="Edit To-Do"
                                                    >
                                                        <Icon name="edit" size={18} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(todo.id, todo.todoDescription)}
                                                        className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                        title="Delete"
                                                    >
                                                        <Icon name="delete" size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={accessLoaded && canEdit ? 3 : 2}
                                        className="py-12 text-center text-sm text-on-surface-variant font-medium"
                                    >
                                        No To-Do items found.
                                        {canAdd && " Click \"Add To-Do Item\" to start."}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Add / Edit Modal — only rendered when user has canAdd or canEdit */}
            {isModalOpen && (canAdd || canEdit) && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeModal} />

                    <div className="bg-white rounded-lg shadow-xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
                        <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
                            <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                                <Icon name={editingItem ? "edit_note" : "playlist_add"} size={22} className="text-primary" />
                                {editingItem ? "Edit To-Do Item" : "Add To-Do Item"}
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
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="empTodoDescription">
                                    To-Do Description <span className="text-primary">*</span>
                                </label>
                                <textarea
                                    id="empTodoDescription"
                                    rows="3"
                                    value={formData.todoDescription}
                                    onChange={(e) => setFormData({ ...formData, todoDescription: e.target.value })}
                                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                                    placeholder="Enter your to-do details..."
                                    required
                                />
                            </div>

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
                                    className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5"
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

export default EmployeeToDoList;
