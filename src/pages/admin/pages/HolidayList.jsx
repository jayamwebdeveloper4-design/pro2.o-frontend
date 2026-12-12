import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import FormattedDateInput from '../../../components/FormattedDateInput';
import React, { useEffect, useState } from "react";

import { useSelector } from "react-redux";

import { useToast } from "../../../context/ToastContext";

import { formatDisplayDate } from "../../../utils/dateFormatter";

import { useConfirmation } from "../../../context/ConfirmationContext";

import {
    getHolidays,
    addHoliday,
    updateHoliday,
    deleteHoliday
} from "../../../api/holidayService";
import useSubmitGuard from "../../../hooks/useSubmitGuard";

const HolidayList = () => {
    const [holidayList, setHolidayList] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const { isSubmitting, guard } = useSubmitGuard();
    const [formData, setFormData] = useState({
        holidayName: "",
        holidayDate: ""
    });

    const toast = useToast();
    const confirm = useConfirmation();
    const user = useSelector((state) => state.auth.user);
    const canEdit = user?.role === 'admin' || !!user?.permissions?.holidayList?.edit;
    const canDelete = user?.role === 'admin' || !!user?.permissions?.holidayList?.delete;

    // load holiday list on mount
    useEffect(() => {
        fetchHolidaysList();
    }, []);

    const fetchHolidaysList = async () => {
        try {
            setIsLoading(true);
            const res = await getHolidays();
            if (res.success) {
                const mapped = res.holidays.map(h => ({
                    id: h._id,
                    holidayName: h.holidayName,
                    holidayDate: h.holidayDate ? h.holidayDate.split('T')[0] : ""
                }));
                setHolidayList(mapped);
            }
        } catch (error) {
            console.error("fetchHolidaysList error:", error);
            toast.error("Failed to load holidays");
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = (id, name) => {
        confirm({
            title: "Delete Holiday",
            message: `Are you sure you want to delete the holiday "${name}"? This will permanently remove the holiday.`,
            confirmText: "Delete",
            type: "danger",
            onConfirm: async () => {
                try {
                    const res = await deleteHoliday(id);
                    if (res.success) {
                        setHolidayList(prev => prev.filter((h) => h.id !== id));
                        toast.success("Holiday deleted successfully");
                    }
                } catch (error) {
                    console.error("Delete holiday error:", error);
                    toast.error(error.response?.data?.message || "Failed to delete holiday");
                }
            }
        });
    };

    const openEditModal = (holiday) => {
        setEditingItem(holiday);
        setFormData({ holidayName: holiday.holidayName, holidayDate: holiday.holidayDate });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({ holidayName: "", holidayDate: "" });
    };

    const handleSubmit = guard(async (e) => {
        e.preventDefault();
        const trimmedName = formData.holidayName.trim();
        if (!trimmedName || !formData.holidayDate) {
            toast.error("Please fill in all fields");
            return;
        }

        try {
            const payload = {
                holidayName: trimmedName,
                holidayDate: formData.holidayDate
            };

            if (editingItem) {
                // Edit mode
                const res = await updateHoliday(editingItem.id, payload);
                if (res.success) {
                    setHolidayList(prev => prev.map((h) =>
                        h.id === editingItem.id
                            ? { ...h, holidayName: trimmedName, holidayDate: formData.holidayDate }
                            : h
                    ));
                    toast.success("Holiday updated successfully");
                    closeModal();
                }
            } else {
                // Add mode
                const res = await addHoliday(payload);
                if (res.success && res.holiday) {
                    const newHoliday = {
                        id: res.holiday._id,
                        holidayName: res.holiday.holidayName,
                        holidayDate: res.holiday.holidayDate ? res.holiday.holidayDate.split('T')[0] : ""
                    };
                    setHolidayList(prev => [...prev, newHoliday]);
                    toast.success("Holiday added successfully");
                    closeModal();
                }
            }
        } catch (error) {
            console.error("Save holiday error:", error);
            toast.error(error.response?.data?.message || "Failed to save holiday");
        }
    });


    const filteredHolidayList = holidayList.filter((holiday) => {
        const matchesSearch = holiday.holidayName.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesSearch;
    });

    return (
        <div className="space-y-6">
            {/* Header section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-headline-lg font-headline-lg text-on-surface">Holiday List</h2>
                        <FrequentlyAccessedStar
                            name="Holiday List"
                            path="/admin/holiday-list"
                            icon="event_available"
                            size={22}
                        />
                    </div>
                    <p className="text-body-md text-on-surface-variant mt-1">
                        Manage Holidays.
                    </p>
                </div>
                {canEdit && (
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
                    >
                        <Icon name="add_circle" size={18} />
                        Add Holidays
                    </button>
                )}
            </div>

            {/* Search */}
            <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
                <div className="relative w-full lg:w-[320px] flex-shrink-0">
                    <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search by Holiday Name..."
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
                                    Holiday Name
                                </th>
                                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                                    Holiday Date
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
                                    message="Loading holidays..."
                                    subMessage="Fetching upcoming scheduled company holidays."
                                    icon="celebration"
                                />
                            ) : filteredHolidayList.length > 0 ? (
                                filteredHolidayList.map((holiday, index) => {

                                    return (
                                        <tr
                                            key={holiday.id}
                                            className="hover:bg-surface-container-lowest/50 transition-colors"
                                        >
                                            <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[70px]">
                                                {index + 1}
                                            </td>
                                            <td className="py-3 px-4">
                                                {holiday.holidayName}
                                            </td>
                                            <td className="py-3 px-4">
                                                {formatDisplayDate(holiday.holidayDate)}
                                            </td>
                                            <td className="py-3 px-4 text-center w-[150px]">
                                                <div className="flex justify-center gap-1">
                                                    {canEdit && (
                                                        <button
                                                            onClick={() => openEditModal(holiday)}
                                                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                            title="Edit holiday"
                                                        >
                                                            <Icon name="edit" size={18} />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button
                                                            onClick={() => handleDelete(holiday.id, holiday.holidayName)}
                                                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                                            title="Delete holiday"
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
                                        No holidays found. Click "Add Holidays" to start.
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
                                {editingItem ? "Edit Holiday" : "Add Holiday"}
                            </h3>
                            <button
                                onClick={closeModal}
                                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
                            >
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            {/* Holiday Name */}
                            <div className="space-y-1">
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="holidayName">
                                    Holiday Name <span className="text-primary">*</span>
                                </label>
                                <input
                                    id="holidayName"
                                    type="text"
                                    value={formData.holidayName}
                                    onChange={(e) => setFormData({ ...formData, holidayName: e.target.value })}
                                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                    placeholder="e.g. New Year's Day"
                                    required
                                />
                            </div>

                            {/* Holiday Date */}
                            <div className="space-y-1">
                                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="holidayDate">
                                    Holiday Date <span className="text-primary">*</span>
                                </label>
                                <FormattedDateInput
                                    id="holidayDate"
                                    value={formData.holidayDate}
                                    onChange={(val) => setFormData({ ...formData, holidayDate: val })}
                                    className="h-10"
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

export default HolidayList;