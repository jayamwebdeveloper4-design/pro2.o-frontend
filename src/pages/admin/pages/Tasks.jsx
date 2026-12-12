import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useEffect, useState } from "react";

import { useSelector } from "react-redux";

import { useToast } from "../../../context/ToastContext";

import { useConfirmation } from "../../../context/ConfirmationContext";

import { getTasks, addTask, updateTask, deleteTask } from "../../../api/taskListService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";


const Tasks = () => {
    const [taskList, setTaskList] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const { isSubmitting, guard } = useSubmitGuard();
    const [formData, setFormData] = useState({
        taskName: "",
        taskDescription: ""
    });

    const toast = useToast();
    const confirm = useConfirmation();
    const user = useSelector((state) => state.auth.user);
    const canEdit = user?.role === 'admin' || !!user?.permissions?.taskTemplates?.edit;
    const canDelete = user?.role === 'admin' || !!user?.permissions?.taskTemplates?.delete;

    // load holiday list from local storage on mount
    useEffect(() => {
        fetchTasksList();
    }, []);

    const fetchTasksList = async () => {
        try {
            setIsLoading(true);
            const res = await getTasks();
            if (res.success) {
                const mapped = res.tasks.map(t => ({
                    id: t._id,
                    taskName: t.taskName,
                    taskDescription: t.taskDescription
                }));
                setTaskList(mapped);
            }
        } catch (error) {
            console.error("fetchTaskList error:", error);
            toast.error("Failed to load tasks");
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = (id, name) => {
        confirm({
            title: "Delete Task",
            message: `Are you sure you want to delete the task "${name}"? This will permanently remove the task.`,
            confirmText: "Delete",
            type: "danger",
            onConfirm: async () => {
                try {
                    const res = await deleteTask(id);
                    if (res.success) {
                        setTaskList(prev => prev.filter((t) => t.id !== id));
                        toast.success("Task deleted successfully");
                    }
                } catch (error) {
                    console.error("Delete task error:", error);
                    toast.error(error.response?.data?.message || "Failed to delete task");
                }
            }
        });
    };

    const openEditModal = (task) => {
        setEditingItem(task);
        setFormData({ taskName: task.taskName, taskDescription: task.taskDescription });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({ taskName: "", taskDescription: "" });
    };

    const handleSubmit = guard(async (e) => {
        e.preventDefault();

        const trimmedName = formData.taskName.trim();

        if (!trimmedName || !formData.taskDescription) {
            toast.error("Please fill in all fields");
            return;
        }

        try {
            if (editingItem) {
                // Update Task
                const response = await updateTask(editingItem.id, {
                    taskName: trimmedName,
                    taskDescription: formData.taskDescription,
                });

                setTaskList((prev) =>
                    prev.map((task) =>
                        task.id === editingItem.id
                            ? response.data
                            : task
                    )
                );

                toast.success("Task updated successfully");
            } else {
                // Create Task
                const response = await addTask({
                    taskName: trimmedName,
                    taskDescription: formData.taskDescription,
                });

                if (response.success) {
                    const newTask = { id: response.data._id, taskName: response.data.taskName, taskDescription: response.data.taskDescription };
                    setTaskList(prev => [newTask, ...prev]);
                }

                toast.success("Task added successfully");
            }

            closeModal();
        } catch (error) {
            console.error(error);
            toast.error(
                error?.response?.data?.message || "Something went wrong"
            );
        }
    });


    const filteredTaskList = taskList.filter((task) => {
        const matchesSearch = (task?.taskName || "")
            .toLowerCase()
            .includes(searchTerm.toLowerCase());

        return matchesSearch;
    });
    return (
        <div className="space-y-6">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-headline-lg font-headline-lg text-on-surface">Task List</h2>
                        <FrequentlyAccessedStar
                            name="Task Templates"
                            path="/admin/prepare-task"
                            icon="assignment"
                            size={22}
                        />
                    </div>
                    <p className="text-body-md text-on-surface-variant mt-1">
                        Manage Task.
                    </p>
                </div>
                {canEdit && (
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
                    >
                        <Icon name="add_circle" size={18} />
                        Add Task
                    </button>
                )}
            </div>

            {/* Search */}
            <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
                <div className="relative w-full lg:w-[320px] flex-shrink-0">
                    <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search by Task Name..."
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
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                                    Task Name
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                                    Task Description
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
                                    message="Loading task templates..."
                                    subMessage="Fetching standardized task definitions."
                                    icon="task_alt"
                                />
                            ) : filteredTaskList.length > 0 ? (
                                filteredTaskList.map((task, index) => {
                                    return (
                                        <tr
                                            key={task.id}
                                            className="hover:bg-surface-container-lowest/50 transition-colors"
                                        >
                                            <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[70px]">
                                                {index + 1}
                                            </td>
                                            <td className="py-3 px-4">
                                                {task.taskName}
                                            </td>
                                            <td className="py-3 px-4">
                                                {task.taskDescription}
                                            </td>
                                            <td className="py-3 px-4 text-center w-[150px]">
                                                <div className="flex justify-center gap-1">
                                                    {canEdit && (
                                                        <button
                                                            onClick={() => openEditModal(task)}
                                                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                            title="Edit task"
                                                        >
                                                            <Icon name="edit" size={18} />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button
                                                            onClick={() => handleDelete(task.id, task.taskName)}
                                                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                            title="Delete task"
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
                                        colSpan="4"
                                        className="py-12 text-center text-sm text-on-surface-variant font-medium"
                                    >
                                        No tasks found. Click "Add Task" to start.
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
                                <Icon name={editingItem ? "edit_document" : "person_add"} size={22} className="text-primary" />
                                {editingItem ? "Edit Task" : "Add Task"}
                            </h3>
                            <button
                                onClick={closeModal}
                                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
                            >
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            {/* Task Name */}
                            <div className="space-y-1">
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="taskName">
                                    Task Name
                                </label>
                                <input
                                    id="taskName"
                                    type="text"
                                    value={formData.taskName}
                                    onChange={(e) => setFormData({ ...formData, taskName: e.target.value })}
                                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                    placeholder="e.g. Task Name"
                                    required
                                />
                            </div>

                            {/* Task Description */}
                            <div className="space-y-1">
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="taskDescription">
                                    Task Description
                                </label>
                                <textarea
                                    id="taskDescription"
                                    type="text"
                                    value={formData.taskDescription}
                                    onChange={(e) => setFormData({ ...formData, taskDescription: e.target.value })}
                                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                    placeholder="e.g. Task Description"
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

export default Tasks;