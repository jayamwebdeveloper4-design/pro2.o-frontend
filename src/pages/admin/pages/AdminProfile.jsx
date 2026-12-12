import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { clearUser } from '../../../store/slices/authSlice';
import {
    getAdminMe,
    updateAdminProfile,
    logoutAdmin,
    triggerTestBackup
} from '../../../api/adminService';
import { useToast } from '../../../context/ToastContext';
import { useConfirmation } from '../../../context/ConfirmationContext';
import chatWebSocketService from '../../../api/chatWebSocketService';

const AdminProfile = () => {
    const toast = useToast();
    const confirm = useConfirmation();
    const navigate = useNavigate();
    const dispatch = useDispatch();

    // ── Admin data ────────────────────────────────────────────────────────────
    const [admin, setAdmin] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isTriggeringBackup, setIsTriggeringBackup] = useState(false);
    const [isBroadcastingUpdate, setIsBroadcastingUpdate] = useState(false);

    // ── Edit profile form ─────────────────────────────────────────────────────
    const [name, setName] = useState('');
    const [mainEmail, setMainEmail] = useState('');
    const [isEditingProfile, setIsEditingProfile] = useState(false);
    const [isSavingName, setIsSavingName] = useState(false);

    // ── Auto Backup Email Toggle state ─────────────────────────────────────────
    const [autoBackupEmailEnabled, setAutoBackupEmailEnabled] = useState(true);

    // ── Fetch admin ───────────────────────────────────────────────────────────
    useEffect(() => {
        const fetchAdmin = async () => {
            try {
                setIsLoading(true);
                const res = await getAdminMe();
                if (res?.admin) {
                    setAdmin(res.admin);
                    setName(res.admin.name || '');
                    setMainEmail(res.admin.email || res.admin.emails?.[0] || '');
                    setAutoBackupEmailEnabled(res.admin.autoBackupEmailEnabled !== false);
                }
            } catch (err) {
                console.error('getAdminMe error:', err);
                toast.error('Failed to load profile');
            } finally {
                setIsLoading(false);
            }
        };
        fetchAdmin();
    }, []);

    // ── Toggle Auto Backup Email ───────────────────────────────────────────────
    const handleToggleAutoBackupEmail = async (newVal) => {
        try {
            setAutoBackupEmailEnabled(newVal);
            const res = await updateAdminProfile({ name, email: mainEmail, autoBackupEmailEnabled: newVal });
            if (res?.admin) {
                setAdmin(res.admin);
                toast.success(newVal ? 'Auto Backup Email Notifications enabled' : 'Auto Backup Email Notifications disabled');
            }
        } catch (err) {
            setAutoBackupEmailEnabled(!newVal);
            toast.error(err?.response?.data?.message || 'Failed to update backup email preference');
        }
    };

    // ── Save profile (name and email) ──────────────────────────────────────────
    const handleSaveName = async (e) => {
        e.preventDefault();
        const trimmedName = name.trim();
        const trimmedEmail = mainEmail.trim().toLowerCase();
        
        if (!trimmedName) return toast.error('Name cannot be empty');
        if (!trimmedEmail) return toast.error('Email cannot be empty');
        
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(trimmedEmail)) return toast.error('Invalid email format');
        
        try {
            setIsSavingName(true);
            const res = await updateAdminProfile({ name: trimmedName, email: trimmedEmail, autoBackupEmailEnabled });
            setAdmin(res.admin);
            setMainEmail(res.admin.email || res.admin.emails?.[0] || '');
            setIsEditingProfile(false);
            toast.success('Profile updated successfully');
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to update profile');
        } finally {
            setIsSavingName(false);
        }
    };

    // ── Trigger Manual Test Backup ──────────────────────────────────────────────
    const handleTriggerTestBackup = async () => {
        try {
            setIsTriggeringBackup(true);
            toast.info('Initiating database backup...');
            const res = await triggerTestBackup();
            if (res?.success) {
                toast.success(res.message || 'Backup completed successfully!');
            } else {
                toast.error(res?.message || 'Backup failed');
            }
        } catch (err) {
            console.error('Trigger backup error:', err);
            toast.error(err?.response?.data?.message || err?.message || 'Failed to trigger backup');
        } finally {
            setIsTriggeringBackup(false);
        }
    };

    // ── Broadcast App Refresh to All Online Users (WebSockets) ────────────────
    const handleBroadcastSystemUpdate = async () => {
        const isConfirmed = await confirm({
            title: 'Broadcast Update to All Users',
            message: 'This will instantly prompt all active Admin, Subadmin, and Employee browser tabs to reload and fetch the latest frontend build. Do you want to proceed?',
            confirmText: 'Broadcast Refresh',
            cancelText: 'Cancel',
            type: 'info'
        });

        if (!isConfirmed) return;

        try {
            setIsBroadcastingUpdate(true);
            const sent = chatWebSocketService.broadcastSystemRefresh(
                'A new frontend version has been deployed. Please refresh your browser.'
            );
            if (sent) {
                toast.success('Update broadcasted! All connected users and tabs will now see the refresh popup.');
            } else {
                toast.error('Unable to send broadcast: WebSocket is connecting. Please try again.');
            }
        } catch (err) {
            console.error('Error broadcasting update:', err);
            toast.error('Failed to broadcast update');
        } finally {
            setTimeout(() => setIsBroadcastingUpdate(false), 2000);
        }
    };

    // ── Loading ───────────────────────────────────────────────────────────────
    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="text-center space-y-2">
                    <Icon name="sync" size={52} className="text-primary animate-spin" />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 w-full">
            {/* Page Header */}
            <div>
                <div className="flex items-center gap-2">
                    <h2 className="text-headline-lg font-headline-lg text-on-surface leading-tight">Admin Profile</h2>
                    <FrequentlyAccessedStar
                        name="Profile"
                        path="/admin/profile"
                        icon="account_circle"
                        size={22}
                    />
                </div>
                <p className="text-body-md text-on-surface-variant mt-1">
                    Update your display name, email address, and backup notification settings.
                </p>
            </div>

            {/* Profile Info Banner */}
            <div className="w-full bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
                {/* Top banner */}
                <div className="h-16 bg-gradient-to-r from-primary/80 via-primary to-primary/60" />

                {/* Avatar + name row */}
                <div className="pt-2 px-6 pb-5">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10">
                        <div className="flex items-end gap-4">
                            {/* Avatar */}
                            <div className="flex-shrink-0">
                                <div className="w-20 h-20 rounded-xl bg-primary text-white flex items-center justify-center font-extrabold text-2xl border-4 border-white shadow-md">
                                    {admin?.name?.charAt(0)?.toUpperCase() || 'A'}
                                </div>
                            </div>

                            {/* Name + email */}
                            <div className="pb-1">
                                <h3 className="text-title-lg font-extrabold text-on-surface leading-tight">
                                    {admin?.name}
                                </h3>
                                <p className="text-sm text-on-surface-variant font-medium">{admin?.email || admin?.emails?.[0]}</p>
                            </div>
                        </div>

                        {/* Role badge */}
                        <div className="pb-1">
                            <span className="bg-primary/10 text-primary border border-primary/20 text-xs px-3 py-1 rounded-full font-bold capitalize">
                                {admin?.role || 'Admin'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Edit Profile Card ────────────────────────────────────────────── */}
            <div className="w-full bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-gradient-to-r from-primary/5 to-transparent">
                    <div className="flex items-center gap-2">
                        <Icon name="manage_accounts" size={20} className="text-primary" />
                        <h3 className="text-title-md font-bold text-on-surface">Edit Profile Details</h3>
                    </div>
                    {!isEditingProfile && (
                        <button
                            type="button"
                            onClick={() => setIsEditingProfile(true)}
                            className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                            title="Edit profile"
                        >
                            <Icon name="edit" size={16} />
                            Edit Profile
                        </button>
                    )}
                </div>

                <form onSubmit={handleSaveName} className="p-6 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Display Name */}
                        <div className="space-y-1.5">
                            <label htmlFor="admin-name" className="font-semibold text-sm text-[#4b5563]">
                                Display Name <span className="text-primary">*</span>
                            </label>
                            <input
                                id="admin-name"
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                readOnly={!isEditingProfile}
                                placeholder="Enter your name"
                                className={`w-full px-3.5 py-2.5 border rounded-lg font-medium text-sm transition-all focus:outline-none ${
                                    isEditingProfile
                                        ? 'bg-white border-primary focus:ring-2 focus:ring-primary/20 text-on-surface shadow-xs'
                                        : 'bg-surface-container-low border-outline-variant/30 text-on-surface-variant cursor-not-allowed opacity-75'
                                }`}
                                required
                            />
                        </div>

                        {/* Email Address */}
                        <div className="space-y-1.5">
                            <label htmlFor="admin-email" className="font-semibold text-sm text-[#4b5563]">
                                Email Address <span className="text-primary">*</span>
                            </label>
                            <input
                                id="admin-email"
                                type="email"
                                value={mainEmail}
                                onChange={(e) => setMainEmail(e.target.value)}
                                readOnly={!isEditingProfile}
                                placeholder="Enter email address"
                                className={`w-full px-3.5 py-2.5 border rounded-lg font-medium text-sm transition-all focus:outline-none ${
                                    isEditingProfile
                                        ? 'bg-white border-primary focus:ring-2 focus:ring-primary/20 text-on-surface shadow-xs'
                                        : 'bg-surface-container-low border-outline-variant/30 text-on-surface-variant cursor-not-allowed opacity-75'
                                }`}
                                required
                            />
                        </div>
                    </div>

                    {isEditingProfile && (
                        <div className="pt-3 flex justify-end gap-3 border-t border-outline-variant/20">
                            <button
                                type="button"
                                onClick={() => {
                                    setIsEditingProfile(false);
                                    setName(admin?.name || '');
                                    setMainEmail(admin?.email || admin?.emails?.[0] || '');
                                }}
                                className="px-5 py-2 border border-outline-variant/50 text-on-surface hover:bg-surface-container-low rounded-lg font-bold text-sm transition-all cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={isSavingName || !name.trim() || !mainEmail.trim() || (name.trim() === admin?.name && mainEmail.trim().toLowerCase() === (admin?.email || admin?.emails?.[0] || '').toLowerCase())}
                                className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Icon name={isSavingName ? 'sync' : 'save'} size={18} />
                                {isSavingName ? 'Saving...' : 'Save Changes'}
                            </button>
                        </div>
                    )}
                </form>
            </div>

            {/* ── Auto Backup Settings Card ─────────────────────────────────────── */}
            <div className="w-full bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div className="px-6 py-4 border-b border-outline-variant/20 bg-gradient-to-r from-emerald-500/5 to-transparent flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Icon name="cloud_download" size={20} className="text-emerald-600" />
                        <div>
                            <h3 className="text-title-md font-bold text-on-surface">Automated Backup Settings</h3>
                            <p className="text-xs text-on-surface-variant">Configure daily database backup email notifications.</p>
                        </div>
                    </div>
                </div>

                <div className="p-6 flex items-center justify-between gap-4 flex-wrap">
                    <div className="space-y-1 max-w-[500px]">
                        <h4 className="text-sm font-bold text-on-surface flex items-center gap-2">
                            Send Daily Backup Email (Zipped JSON)
                            {autoBackupEmailEnabled ? (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">ON</span>
                            ) : (
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-full">OFF</span>
                            )}
                        </h4>
                        <p className="text-xs text-on-surface-variant leading-relaxed">
                            When enabled (ON), the daily 9:00 AM IST database backup will be compressed into a <code>.json.gz</code> zip archive and automatically emailed to <strong>projectmanager@webscape.co.in</strong>. If disabled (OFF), backups are stored on the server only.
                        </p>
                    </div>

                    {/* Controls (Test Backup button & Toggle Switch) */}
                    <div className="flex items-center gap-4">
                        <button
                            type="button"
                            onClick={handleTriggerTestBackup}
                            disabled={isTriggeringBackup}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs transition-all flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Trigger manual database backup now and send email if enabled"
                        >
                            <Icon name={isTriggeringBackup ? 'sync' : 'cloud_upload'} size={16} className={isTriggeringBackup ? 'animate-spin' : ''} />
                            {isTriggeringBackup ? 'Backing up...' : ' Backup Now'}
                        </button>

                        <button
                            type="button"
                            onClick={() => handleToggleAutoBackupEmail(!autoBackupEmailEnabled)}
                            className={`relative inline-flex h-7 w-14 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                autoBackupEmailEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                            }`}
                            role="switch"
                            aria-checked={autoBackupEmailEnabled}
                        >
                            <span
                                aria-hidden="true"
                                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                    autoBackupEmailEnabled ? 'translate-x-7' : 'translate-x-0'
                                }`}
                            />
                        </button>
                    </div>
                </div>
            </div>

            {/* ── System Version & Deploy Update Broadcast Card ── */}
            <div className="w-full bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div className="px-6 py-4 border-b border-outline-variant/20 bg-gradient-to-r from-teal-500/5 to-transparent flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Icon name="rocket_launch" size={20} className="text-teal-600" />
                        <div>
                            <h3 className="text-title-md font-bold text-on-surface">System Update & Broadcast Refresh</h3>
                            <p className="text-xs text-on-surface-variant">Notify all online users (Admins, Subadmins, and Employees) to reload their browser for newly uploaded frontend updates.</p>
                        </div>
                    </div>
                </div>

                <div className="p-6 flex items-center justify-between gap-4 flex-wrap">
                    <div className="space-y-1 max-w-[550px]">
                        <h4 className="text-sm font-bold text-on-surface flex items-center gap-2">
                            Broadcast App Update (WebSockets)
                        </h4>
                        <p className="text-xs text-on-surface-variant leading-relaxed">
                            When you upload a new build to the server, click this button to send an instant real-time WebSocket notification to all active browser tabs across all users (including other Admin tabs, Subadmins, and Employees) asking them to reload and fetch the latest version.
                        </p>
                    </div>

                    <div>
                        <button
                            type="button"
                            onClick={handleBroadcastSystemUpdate}
                            disabled={isBroadcastingUpdate}
                            className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg font-bold text-xs transition-all flex items-center gap-2 shadow-sm shadow-emerald-600/20 active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Broadcast update to all active users and tabs"
                        >
                            <Icon name="refresh" size={18} className={isBroadcastingUpdate ? 'animate-spin' : ''} />
                            {isBroadcastingUpdate ? 'Broadcasting...' : 'Broadcast Refresh to All'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminProfile;
