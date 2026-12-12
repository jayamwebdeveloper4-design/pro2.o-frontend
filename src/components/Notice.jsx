import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import FormattedDateInput from './FormattedDateInput';
import { useToast } from '../context/ToastContext';
import { formatDateOnly } from '../utils/dateFormatter';
import {
  createNoticeRequest,
  reviewNoticeRequest,
  modifyNoticeRequest,
  completeNoticeRequest,
  cancelNoticeRequest
} from '../api/noticeRequestService';
import useSubmitGuard from '../hooks/useSubmitGuard';

/**
 * Backward-compatible helper for calculating default suggested notice end date (30 days ahead)
 */
export const calculateTwoMonthsEndDate = (startDateStr) => {
  if (!startDateStr) return '';
  const s = new Date(startDateStr);
  if (isNaN(s.getTime())) return '';
  const e = new Date(s);
  e.setDate(e.getDate() + 30);
  const year = e.getFullYear();
  const month = String(e.getMonth() + 1).padStart(2, '0');
  const day = String(e.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * 1. Employee Notice / Resignation Request Modal Popup
 * Employee inputs:
 *  - Start Date
 *  - Reason for Resignation
 * Admin will subsequently review and assign the employee's official Last Working Date.
 */
export function EmployeeNoticeModal({ isOpen, onClose, onSuccess, initialStartDate }) {
  const toast = useToast();
  const { isSubmitting, guard } = useSubmitGuard();

  const getTodayStr = () => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  };

  const [startDate, setStartDate] = useState(initialStartDate || getTodayStr());
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStartDate(initialStartDate || getTodayStr());
      setReason('');
    }
  }, [isOpen, initialStartDate]);

  if (!isOpen) return null;

  const handleSubmit = guard(async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!startDate) {
      toast.error('Please select a notice start date.');
      return;
    }

    if (!reason.trim()) {
      toast.error('Please provide a reason for resignation.');
      return;
    }

    try {
      const payload = {
        startDate,
        noticeStartDate: startDate,
        reason: reason.trim()
      };

      const res = await createNoticeRequest(payload);
      if (res?.success) {
        toast.success(res.message || 'Notice request submitted successfully for Admin review.');
        onClose();
        if (onSuccess) onSuccess(res.data);
      } else {
        toast.error(res?.message || 'Failed to submit notice request.');
      }
    } catch (err) {
      console.error('Notice request error:', err);
      toast.error(err.response?.data?.message || 'Failed to submit notice request.');
    }
  });

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-outline-variant/30 animate-toast-in flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-purple-50/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
              <Icon name="event_repeat" size={20} />
            </div>
            <div>
              <h3 className="text-title-sm font-bold text-on-surface">Apply for Notice Period</h3>
              <p className="text-[11px] text-on-surface-variant font-medium">Resignation Request</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Start Date */}
          <div>
            <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
              Notice Start Date <span className="text-rose-500">*</span>
            </label>
            <FormattedDateInput
              value={startDate}
              onChange={(val) => setStartDate(val)}
              className="h-11 w-full bg-surface-container-low"
              placeholder="DD/MM/YYYY"
            />
          </div>

          {/* Info Card explaining Admin will assign Last Working Date */}
          <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl space-y-1.5 text-xs">
            <div className="flex items-center gap-2 text-purple-900 font-bold">
              <Icon name="info" size={16} className="text-purple-600 flex-shrink-0" />
              <span>Notice Period Process</span>
            </div>
            <p className="text-[11px] text-purple-800 leading-relaxed">
              Your resignation request will be sent to the Administrator for review. The Admin will assign your official <strong>Last Working Date</strong>.
            </p>
          </div>

          {/* Reason */}
          <div>
            <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
              Reason for Resignation <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={4}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter details and reason for your notice request..."
              className="w-full text-xs bg-surface-container-low border border-outline-variant/30 rounded-xl p-3 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium leading-relaxed resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex justify-end gap-3 border-t border-outline-variant/20">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-on-surface-variant bg-surface-container rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-bold text-white bg-primary rounded-xl shadow-md shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Icon name="sync" size={15} className="animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Icon name="send" size={15} />
                  <span>Submit Request</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * 2. Admin Notice Review & Management Modal Popup
 * - If Pending: Admin assigns the Last Working Date and can Accept or Reject.
 * - If Active Notice: Admin can edit/update the Last Working Date, Cancel Notice (restore active), or Complete Notice (make inactive early).
 * - Once the Last Working Date has passed, the employee automatically transitions to Inactive status.
 */
export function AdminNoticeReviewModal({ isOpen, onClose, request, onSuccess }) {
  const toast = useToast();
  const { isSubmitting, guard } = useSubmitGuard();

  const getTodayStr = () => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  };

  const toInputDate = (d) => {
    if (!d) return '';
    try {
      const parsed = new Date(d);
      if (isNaN(parsed.getTime())) return '';
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    } catch {
      return '';
    }
  };

  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [completeMode, setCompleteMode] = useState(false);
  const [completeRemarks, setCompleteRemarks] = useState('');
  const [relievingDateInput, setRelievingDateInput] = useState(getTodayStr());
  const [cancelMode, setCancelMode] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Admin-assigned Last Working Date state
  const [lastWorkingDateInput, setLastWorkingDateInput] = useState('');
  const [initialLastDate, setInitialLastDate] = useState('');
  const [adminRemarks, setAdminRemarks] = useState('');

  useEffect(() => {
    if (isOpen && request) {
      setRejectMode(false);
      setRejectionReason('');
      setCompleteMode(false);
      setCompleteRemarks('');
      setRelievingDateInput(getTodayStr());
      setCancelMode(false);
      setCancelReason('');
      setAdminRemarks(request.adminRemarks || '');

      const existingEnd = toInputDate(
        request.calculatedEndDate || request.noticeEndDate || request.originalEndDate
      );

      if (existingEnd) {
        setLastWorkingDateInput(existingEnd);
        setInitialLastDate(existingEnd);
      } else {
        // Do not pre-fill any date for pending notice requests; Admin will enter the date
        setLastWorkingDateInput('');
        setInitialLastDate('');
      }
    }
  }, [isOpen, request]);

  if (!isOpen || !request) return null;

  const isPending = request.status === 'Pending';
  const isActive = request.status === 'Approved' || request.status === 'Active' || (!request.status && (request.noticeStartDate || request.noticePeriod));

  const startDateDisplay = request.noticeStartDate || request.startDate || request.createdAt;

  const calculateDaysRemaining = (endDateStr) => {
    if (!endDateStr) return null;
    const end = new Date(endDateStr);
    const now = new Date();
    if (isNaN(end.getTime())) return null;
    end.setHours(23, 59, 59, 999);
    now.setHours(0, 0, 0, 0);
    const diff = end.getTime() - now.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  // Only calculate remaining days if Admin has entered a date in the input
  const remainingDays = lastWorkingDateInput ? calculateDaysRemaining(lastWorkingDateInput) : null;

  // 1. Pending Request Decision (Accept / Reject)
  const handleDecision = guard(async (action) => {
    if (action === 'Reject' && !rejectionReason.trim()) {
      toast.error('Please enter a rejection reason.');
      return;
    }

    if (action === 'Accept' && !lastWorkingDateInput) {
      toast.error('Please specify the employee\'s Last Working Date.');
      return;
    }

    try {
      const payload = {
        action,
        rejectionReason: action === 'Reject' ? rejectionReason.trim() : undefined,
        lastWorkingDate: lastWorkingDateInput,
        noticeStartDate: startDateDisplay,
        adminRemarks: adminRemarks.trim()
      };

      const res = await reviewNoticeRequest(request._id || request.id, payload);
      if (res?.success) {
        toast.success(
          action === 'Accept'
            ? `Notice period approved. Last working date set to ${formatDateOnly(lastWorkingDateInput)}.`
            : 'Notice request rejected successfully.'
        );
        onClose();
        if (onSuccess) onSuccess(res.data);
      } else {
        toast.error(res?.message || 'Failed to update request.');
      }
    } catch (err) {
      console.error('Review notice error:', err);
      toast.error(err.response?.data?.message || 'Failed to update request.');
    }
  });

  // 2. Update Last Working Date for Active Notice
  const handleUpdateLastDate = guard(async () => {
    if (!lastWorkingDateInput) {
      toast.error('Please select a valid Last Working Date.');
      return;
    }

    try {
      const payload = {
        lastWorkingDate: lastWorkingDateInput,
        noticeStartDate: startDateDisplay,
        adminRemarks: adminRemarks.trim()
      };

      const res = await modifyNoticeRequest(request._id || request.id, payload);
      if (res?.success) {
        toast.success(`Last working date updated to ${formatDateOnly(lastWorkingDateInput)}.`);
        setInitialLastDate(lastWorkingDateInput);
        if (onSuccess) onSuccess(res.data);
      } else {
        toast.error(res?.message || 'Failed to update last working date.');
      }
    } catch (err) {
      console.error('Update last date error:', err);
      toast.error(err.response?.data?.message || 'Failed to update last working date.');
    }
  });

  // 3. Early / Manual Complete Notice Period (Relieve Employee & Make Inactive Immediately)
  const handleCompleteNotice = guard(async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    try {
      const payload = {
        relievingDate: relievingDateInput || getTodayStr(),
        adminRemarks: completeRemarks.trim() || 'Notice period completed manually by Admin.'
      };
      const res = await completeNoticeRequest(request._id || request.id, payload);
      if (res?.success) {
        toast.success(res.message || 'Notice period completed. Employee is now marked as Inactive.');
        onClose();
        if (onSuccess) onSuccess(res.data);
      } else {
        toast.error(res?.message || 'Failed to complete notice period.');
      }
    } catch (err) {
      console.error('Complete notice error:', err);
      toast.error(err.response?.data?.message || 'Failed to complete notice period.');
    }
  });

  // 4. Cancel / Revoke Notice Period (Restore to Active)
  const handleCancelNotice = guard(async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!cancelReason.trim()) {
      toast.error('Please enter a cancellation reason.');
      return;
    }
    try {
      const payload = {
        cancelledReason: cancelReason.trim()
      };
      const res = await cancelNoticeRequest(request._id || request.id, payload);
      if (res?.success) {
        toast.success(res.message || 'Notice period cancelled. Employee restored to Active status.');
        onClose();
        if (onSuccess) onSuccess(res.data);
      } else {
        toast.error(res?.message || 'Failed to cancel notice period.');
      }
    } catch (err) {
      console.error('Cancel notice error:', err);
      toast.error(err.response?.data?.message || 'Failed to cancel notice period.');
    }
  });

  const isDateModified = isActive && lastWorkingDateInput && lastWorkingDateInput !== initialLastDate;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-outline-variant/30 animate-toast-in flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/20">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
              isActive ? 'bg-purple-100 text-purple-700' : 'bg-primary/10 text-primary'
            }`}>
              <Icon name={isActive ? "hourglass_top" : "rate_review"} size={20} />
            </div>
            <div>
              <h3 className="text-title-sm font-bold text-on-surface">
                {isActive ? 'Manage Active Notice Period' : 'Review Resignation Request'}
              </h3>
              <p className="text-[11px] text-on-surface-variant font-medium">
                {isActive ? 'Notice Period & Last Working Date Management' : 'Employee Notice Period Review'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Body Details */}
        <div className="p-6 space-y-4">
          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/20 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <span className="font-bold text-on-surface-variant">Employee:</span>
              <span className="font-extrabold text-on-surface text-sm">
                {request.employeeName || request.employeeId?.name || 'Employee'}
              </span>
            </div>

            <div className="flex justify-between items-center">
              <span className="font-bold text-on-surface-variant">Notice Start Date:</span>
              <span className="font-semibold text-on-surface">
                {formatDateOnly(startDateDisplay) || '—'}
              </span>
            </div>

            {/* Last Working Date (Editable for Admin) */}
            <div className="p-3.5 bg-white rounded-xl border border-outline-variant/30 space-y-2">
              <div className="flex justify-between items-center gap-2 flex-wrap">
                <label className="font-bold text-on-surface-variant uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Icon name="event" size={14} className="text-emerald-700" />
                  <span>Last Working Date {isPending && <span className="text-rose-500">*</span>}</span>
                </label>

                <div className="flex items-center gap-2">
                  {/* Dynamic Real-Time Remaining Days Display */}
                  {remainingDays !== null && (
                    <div className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border flex items-center gap-1.5 shadow-2xs animate-fade-in ${
                      remainingDays > 1
                        ? 'bg-amber-50 text-amber-900 border-amber-200'
                        : remainingDays === 1
                          ? 'bg-amber-100 text-amber-950 border-amber-300'
                          : remainingDays === 0
                            ? 'bg-emerald-100 text-emerald-950 border-emerald-300'
                            : 'bg-rose-50 text-rose-900 border-rose-200'
                    }`}>
                      <Icon
                        name={remainingDays <= 0 ? "check_circle" : "hourglass_top"}
                        size={13}
                        className={remainingDays <= 0 ? "text-emerald-700" : "text-amber-600"}
                      />
                      <span>
                        {remainingDays > 1 && <><strong>{remainingDays}</strong> days remaining</>}
                        {remainingDays === 1 && <><strong>1 day remaining</strong> (Final day)</>}
                        {remainingDays === 0 && <><strong>Final Day Today</strong></>}
                        {remainingDays < 0 && <>Date passed</>}
                      </span>
                    </div>
                  )}

                  {isDateModified && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleUpdateLastDate}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg shadow-xs active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1"
                      title="Save newly selected Last Working Date"
                    >
                      <Icon name="check" size={13} />
                      <span>Save New Date</span>
                    </button>
                  )}
                </div>
              </div>

              <input
                type="date"
                value={lastWorkingDateInput}
                onChange={(e) => setLastWorkingDateInput(e.target.value)}
                className="w-full h-10 bg-surface-container-lowest border border-slate-300 rounded-lg px-3 text-xs font-bold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
              />
              <p className="text-[10px] text-on-surface-variant italic">
                * The employee will remain active until this date ends, and will automatically transition to <strong>Inactive</strong> the following day.
              </p>
            </div>

            {/* Status & Timeline calculation (Visible once Admin enters a date, or shows Pending status) */}
            <div className="flex justify-between items-center pt-1 border-t border-outline-variant/10 text-xs">
              <span className="font-bold text-on-surface-variant">Status &amp; Timeline:</span>
              {lastWorkingDateInput && remainingDays !== null ? (
                <>
                  {remainingDays > 1 && (
                    <span className="font-bold px-2.5 py-0.5 rounded-full text-[11px] bg-amber-50 text-amber-900 border border-amber-200 inline-flex items-center gap-1">
                      <Icon name="hourglass_top" size={12} className="text-amber-600" />
                      <strong>{remainingDays}</strong> days remaining (until {formatDateOnly(lastWorkingDateInput)})
                    </span>
                  )}
                  {remainingDays === 1 && (
                    <span className="font-bold px-2.5 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-950 border border-amber-300 inline-flex items-center gap-1">
                      <Icon name="alarm" size={12} className="text-amber-700" />
                      <strong>1 day remaining</strong> (Final day tomorrow)
                    </span>
                  )}
                  {remainingDays === 0 && (
                    <span className="font-bold px-2.5 py-0.5 rounded-full text-[11px] bg-emerald-100 text-emerald-950 border border-emerald-300 inline-flex items-center gap-1">
                      <Icon name="check_circle" size={12} className="text-emerald-700" />
                      <strong>Final Working Day Today</strong> (Inactive tomorrow)
                    </span>
                  )}
                  {remainingDays < 0 && (
                    <span className="font-bold px-2.5 py-0.5 rounded-full text-[11px] bg-rose-50 text-rose-900 border border-rose-200 inline-flex items-center gap-1">
                      <Icon name="history" size={12} className="text-rose-600" />
                      Last date passed (Transitioning to Inactive)
                    </span>
                  )}
                </>
              ) : (
                <span className="font-bold px-2.5 py-0.5 rounded-full text-[11px] bg-purple-50 text-purple-800 border border-purple-200 inline-flex items-center gap-1">
                  <Icon name="pending_actions" size={12} className="text-purple-600" />
                  <span>Pending Admin Review (Enter Last Working Date above)</span>
                </span>
              )}
            </div>

            {/* Reason for Resignation */}
            {request.reason && (
              <div className="pt-2 border-t border-outline-variant/15">
                <span className="font-bold text-on-surface-variant block mb-1">Reason for Resignation:</span>
                <p className="p-2.5 bg-white rounded-lg border border-outline-variant/20 text-on-surface italic leading-relaxed whitespace-pre-wrap">
                  "{request.reason}"
                </p>
              </div>
            )}
          </div>

          {/* Pending Request: Rejection Form Input if in Reject Mode */}
          {isPending && rejectMode && (
            <div className="space-y-2 animate-toast-in bg-rose-50/60 p-3.5 rounded-xl border border-rose-200">
              <label className="block text-xs font-bold text-rose-800 uppercase tracking-wider">
                Rejection Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Explain why this request is being rejected..."
                className="w-full text-xs bg-white border border-rose-300 rounded-lg p-2.5 text-on-surface focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium leading-relaxed resize-none"
              />
            </div>
          )}

          {/* Pending Request: Optional Admin Remarks */}
          {isPending && !rejectMode && (
            <div>
              <label className="block text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">
                Admin Remarks (Optional)
              </label>
              <input
                type="text"
                value={adminRemarks}
                onChange={(e) => setAdminRemarks(e.target.value)}
                placeholder="e.g. Approved. Handover to be completed by last date."
                className="w-full h-9 bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          )}

          {/* Active Notice: Early Completion Form (Make Inactive Immediately) */}
          {isActive && completeMode && (
            <div className="space-y-3 animate-toast-in bg-emerald-50/60 p-4 rounded-xl border border-emerald-200">
              <div className="flex items-center gap-2 text-emerald-900">
                <Icon name="check_circle" size={18} className="text-emerald-700" />
                <h4 className="text-xs font-bold uppercase tracking-wide">Manual Complete Notice Period (Make Inactive)</h4>
              </div>
              <p className="text-[11px] text-emerald-800 leading-relaxed">
                This will complete the notice period early and officially mark the employee as <strong>Inactive</strong> right now.
              </p>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Actual Relieving Date
                </label>
                <input
                  type="date"
                  value={relievingDateInput}
                  onChange={(e) => setRelievingDateInput(e.target.value)}
                  className="w-full h-9 bg-white border border-slate-300 rounded-lg px-3 text-xs text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Remarks / Handover Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={completeRemarks}
                  onChange={(e) => setCompleteRemarks(e.target.value)}
                  placeholder="e.g. Completed all handovers and marked inactive early on mutual agreement..."
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2 text-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none font-medium"
                />
              </div>
            </div>
          )}

          {/* Active Notice: Cancel Notice Period Form */}
          {isActive && cancelMode && (
            <div className="space-y-3 animate-toast-in bg-amber-50/60 p-4 rounded-xl border border-amber-200">
              <div className="flex items-center gap-2 text-amber-900">
                <Icon name="cancel" size={18} className="text-amber-700" />
                <h4 className="text-xs font-bold uppercase tracking-wide">Cancel Notice Period</h4>
              </div>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                This will cancel the resignation and restore the employee back to normal <strong>Active</strong> status.
              </p>

              <div>
                <label className="block text-[11px] font-bold text-amber-900 uppercase tracking-wider mb-1">
                  Cancellation Reason <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Explain why the notice period is being cancelled..."
                  className="w-full text-xs bg-white border border-amber-300 rounded-lg p-2 text-on-surface focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none font-medium"
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-3 flex items-center justify-between border-t border-outline-variant/20">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-on-surface-variant bg-surface-container rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Close
            </button>

            {/* If Pending: Reject / Accept */}
            {isPending && (
              <div className="flex items-center gap-2">
                {!rejectMode ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setRejectMode(true)}
                      className="px-4 py-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition-all cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Icon name="close" size={15} />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleDecision('Accept')}
                      className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 rounded-xl shadow-md shadow-emerald-600/20 hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Icon name="check" size={16} />
                      <span>Approve &amp; Set Last Date</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setRejectMode(false)}
                      className="px-3.5 py-2 text-xs font-bold text-on-surface-variant bg-surface-container rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleDecision('Reject')}
                      className="px-5 py-2 text-xs font-bold text-white bg-rose-600 rounded-xl shadow-md shadow-rose-600/20 hover:bg-rose-700 active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Icon name="cancel" size={15} />
                      <span>Confirm Reject</span>
                    </button>
                  </>
                )}
              </div>
            )}

            {/* If Active Notice: Complete Early / Cancel */}
            {isActive && (
              <div className="flex items-center gap-2">
                {!completeMode && !cancelMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCancelMode(true)}
                      className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-all cursor-pointer inline-flex items-center gap-1.5"
                      title="Cancel Notice Period and Restore Employee to Active"
                    >
                      <Icon name="cancel" size={15} className="text-slate-600" />
                      <span>Cancel Notice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompleteMode(true)}
                      className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-1.5"
                      title="Manually Complete Notice Period and Make Employee Inactive Early"
                    >
                      <Icon name="check_circle" size={16} />
                      <span>Complete Notice (Make Inactive)</span>
                    </button>
                  </>
                )}

                {completeMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCompleteMode(false)}
                      className="px-3.5 py-2 text-xs font-bold text-on-surface-variant bg-surface-container rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleCompleteNotice}
                      className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Icon name="check_circle" size={16} />
                      <span>Confirm &amp; Make Inactive</span>
                    </button>
                  </>
                )}

                {cancelMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCancelMode(false)}
                      className="px-3.5 py-2 text-xs font-bold text-on-surface-variant bg-surface-container rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleCancelNotice}
                      className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md shadow-rose-600/20 active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Icon name="cancel" size={15} />
                      <span>Confirm Cancel</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 3. Notice Period Active Banner
 */
export function NoticePeriodBanner({ noticeRequest, employeeStatus, onWithdrawClick, isAdmin = false }) {
  if (!noticeRequest && employeeStatus !== 'Notice Period') return null;

  const isInNotice = employeeStatus === 'Notice Period' || noticeRequest?.status === 'Approved';
  const isPending = noticeRequest?.status === 'Pending';

  const calculateDaysRemaining = (endDateStr) => {
    if (!endDateStr) return null;
    const end = new Date(endDateStr);
    const now = new Date();
    if (isNaN(end.getTime())) return null;
    end.setHours(23, 59, 59, 999);
    now.setHours(0, 0, 0, 0);
    const diff = end.getTime() - now.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  if (isInNotice) {
    const startDate = noticeRequest?.noticeStartDate || noticeRequest?.startDate;
    const endDate = noticeRequest?.calculatedEndDate || noticeRequest?.noticeEndDate || noticeRequest?.originalEndDate;
    const remaining = calculateDaysRemaining(endDate);

    return (
      <div className="bg-white rounded-xl border border-purple-200 shadow-sm p-5 space-y-4 animate-toast-in">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-purple-100">
          <div className="flex items-center gap-2.5">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-purple-600"></span>
            </span>
            <span className="text-xs font-bold tracking-wider uppercase px-3 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-full">
              Notice Period Active
            </span>
          </div>

          {/* Days remaining badge only visible to Admin; Employee view only shows the Last Working Date */}
          {isAdmin && remaining !== null && (
            <div className="text-xs font-bold bg-amber-50 px-3 py-1 rounded-lg border border-amber-200 text-amber-900 flex items-center gap-1.5 shadow-2xs">
              <Icon name="hourglass_top" size={15} className="text-amber-600" />
              <span>
                {remaining > 1 && <><strong>{remaining}</strong> days remaining</>}
                {remaining === 1 && <><strong>1 day remaining</strong> (Final day tomorrow)</>}
                {remaining === 0 && <><strong>Final Working Day Today</strong></>}
                {remaining < 0 && <>Last working date passed</>}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-surface-container-low p-3 rounded-lg border border-outline-variant/20">
            <span className="text-on-surface-variant font-medium block">Notice Start Date</span>
            <span className="font-bold text-on-surface text-sm mt-0.5 block">{formatDateOnly(startDate) || '—'}</span>
          </div>
          {endDate ? (
            <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-300">
              <span className="text-emerald-800 font-medium block">Last Working Date</span>
              <span className="font-black text-emerald-900 text-sm mt-0.5 block">{formatDateOnly(endDate)}</span>
            </div>
          ) : (
            <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
              <span className="text-amber-800 font-medium block">Last Working Date</span>
              <span className="font-semibold text-amber-900 text-xs mt-0.5 block">Awaiting Admin Assignment</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-4 text-xs space-y-2 animate-toast-in">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-900 font-bold">
            <Icon name="pending_actions" size={18} className="text-amber-600" />
            <span>Resignation Request Submitted (Pending Admin Review &amp; Last Date Assignment)</span>
          </div>
          {onWithdrawClick && (
            <button
              type="button"
              onClick={onWithdrawClick}
              className="px-3 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold text-xs hover:bg-rose-100 transition-colors cursor-pointer"
            >
              Withdraw
            </button>
          )}
        </div>
        <p className="text-on-surface-variant italic pl-6">
          "{noticeRequest.reason}"
        </p>
      </div>
    );
  }

  return null;
}

export default {
  EmployeeNoticeModal,
  AdminNoticeReviewModal,
  NoticePeriodBanner,
  calculateTwoMonthsEndDate
};
