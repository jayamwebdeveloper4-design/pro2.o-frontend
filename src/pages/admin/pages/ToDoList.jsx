import Icon from '../../../components/Icon';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useSelector } from "react-redux";

import { useToast } from "../../../context/ToastContext";

import { useConfirmation } from "../../../context/ConfirmationContext";

import { getTodos, addTodo, updateTodo, deleteTodo } from "../../../api/todoService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

const ToDoList = () => {
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const canEdit = user?.role === 'admin' || !!user?.permissions?.todo?.edit;
  const canDelete = user?.role === 'admin' || !!user?.permissions?.todo?.delete;
  const [todos, setTodos] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  const { isSubmitting: isModalSaving, guard: guardAdd } = useSubmitGuard();
  const { isSubmitting: isUpdating, guard: guardUpdate } = useSubmitGuard();

  // Add modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalDescription, setModalDescription] = useState("");

  // Edit modal state
  const [editingItem, setEditingItem] = useState(null);
  const [editDescription, setEditDescription] = useState("");

  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    fetchToDoList();
  }, []);

  const fetchToDoList = async () => {
    try {
      setIsLoading(true);
      const res = await getTodos();
      if (res.success) {
        setTodos(res.todos.map(t => ({ id: t._id, todoDescription: t.todoDescription })));
      }
    } catch (error) {
      console.error("fetchToDoList error:", error);
      toast.error("Failed to load To-Do list");
    } finally {
      setIsLoading(false);
    }
  };

  // ── Add Modal Handlers ────────────────────────────────────────────────────
  const openAddModal = () => {
    setModalDescription("");
    setIsAddModalOpen(true);
  };

  const closeAddModal = () => {
    setIsAddModalOpen(false);
    setModalDescription("");
  };

  const handleModalAdd = guardAdd(async (e) => {
    e.preventDefault();
    const trimmed = modalDescription.trim();
    if (!trimmed) { toast.error("Please enter a description"); return; }
    try {
      const res = await addTodo({ todoDescription: trimmed });
      if (res.success) {
        setTodos(prev => [{ id: res.data._id, todoDescription: trimmed }, ...prev]);
        closeAddModal();
        toast.success("To-Do item added successfully");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to add To-Do item");
    }
  });

  // ── Edit Modal ────────────────────────────────────────────────────────────
  const openEditModal = (item) => {
    setEditingItem(item);
    setEditDescription(item.todoDescription);
  };

  const closeEditModal = () => {
    setEditingItem(null);
    setEditDescription("");
  };

  const handleUpdate = guardUpdate(async (e) => {
    e.preventDefault();
    const trimmed = editDescription.trim();
    if (!trimmed) { toast.error("Please enter a description"); return; }
    try {
      const res = await updateTodo(editingItem.id, { todoDescription: trimmed });
      if (res.success) {
        setTodos(prev => prev.map(t => t.id === editingItem.id ? { ...t, todoDescription: trimmed } : t));
        toast.success("To-Do item updated successfully");
        closeEditModal();
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update To-Do item");
    }
  });

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = async (id, descriptionText) => {
    const truncated = descriptionText.length > 30 ? descriptionText.substring(0, 30) + "..." : descriptionText;
    confirm({
      title: "Delete To-Do Item",
      message: `Are you sure you want to delete "${truncated}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteTodo(id);
          if (res.success) {
            setTodos(prev => prev.filter(t => t.id !== id));
            toast.success("To-Do item deleted successfully");
          }
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to delete To-Do item");
        }
      }
    });
  };

  const filteredTodos = todos.filter(t =>
    t.todoDescription.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Header */}
      <div>
        <h2 className="text-headline-lg font-headline-lg text-on-surface">To-Do List</h2>
        <p className="text-body-md text-on-surface-variant mt-1">Configure Project To-Do items.</p>
      </div>

      {/* Search & Add Button */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4">
        <div className="relative w-full sm:w-[320px]">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
          <input
            type="text"
            placeholder="Search To-Do items..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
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

        {canEdit && (
          <button
            type="button"
            onClick={openAddModal}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 h-11 self-end sm:self-auto"
          >
            <Icon name="add_circle" size={18} />
            Add To-Do Item
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[500px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[80px]">S.No.</th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">To-Do Description</th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <tr>
                  <td colSpan="3" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    Loading To-Do items...
                  </td>
                </tr>
              ) : filteredTodos.length > 0 ? (
                filteredTodos.map((todo, index) => (
                  <tr key={todo.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                    <td className="py-3.5 px-4 text-sm font-semibold text-on-surface-variant">{index + 1}</td>
                    <td className="py-3.5 px-4 text-sm font-medium text-on-surface leading-relaxed">{todo.todoDescription}</td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex justify-center gap-1">
                        {canEdit && (
                          <button
                            onClick={() => openEditModal(todo)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                            title="Edit"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => handleDelete(todo.id, todo.todoDescription)}
                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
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
                  <td colSpan="3" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No To-Do items found. Click &quot;Add To-Do Item&quot; to start.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Edit Modal ────────────────────────────────────────────────────── */}
      {editingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeEditModal} />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[460px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">

            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="edit_note" size={20} className="text-primary" />
                Edit To-Do Item
              </h3>
              <button
                onClick={closeEditModal}
                disabled={isUpdating}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleUpdate} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editTodoDesc">
                  Description <span className="text-primary">*</span>
                </label>
                <textarea
                  id="editTodoDesc"
                  rows="3"
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                  placeholder="Enter to-do description..."
                  autoFocus
                  required
                />
              </div>
              <div className="pt-2 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isUpdating}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isUpdating ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={18} />
                      Save
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Add Modal ─────────────────────────────────────────────────────── */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeAddModal} />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[460px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">

            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="playlist_add" size={20} className="text-primary" />
                Add New To-Do Item
              </h3>
              <button
                type="button"
                onClick={closeAddModal}
                disabled={isModalSaving}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleModalAdd} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="addTodoDesc">
                  Description <span className="text-primary">*</span>
                </label>
                <textarea
                  id="addTodoDesc"
                  rows="3"
                  value={modalDescription}
                  onChange={e => setModalDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                  placeholder="Enter to-do description..."
                  autoFocus
                  required
                />
              </div>
              <div className="pt-2 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={closeAddModal}
                  disabled={isModalSaving}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isModalSaving || !modalDescription.trim()}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isModalSaving ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={18} />
                      Save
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

export default ToDoList;