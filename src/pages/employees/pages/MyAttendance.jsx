import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import React, { useState, useEffect, useMemo } from 'react';

import { useParams, useNavigate } from 'react-router-dom';

import { getHolidays } from '../../../api/holidayService';
import { getMyAttendance } from '../../../api/attendanceService';
import { getEmployeeNoticeRequests, withdrawNoticeRequest } from '../../../api/noticeRequestService';
import { EmployeeNoticeModal, NoticePeriodBanner } from '../../../components/Notice';
import { useToast } from '../../../context/ToastContext';


const LAUNCH_YEAR = Number(import.meta.env.VITE_ATTENDANCE_START_YEAR) || 2024;
const LAUNCH_MONTH = import.meta.env.VITE_ATTENDANCE_START_MONTH ? Number(import.meta.env.VITE_ATTENDANCE_START_MONTH) - 1 : 0; // 0-indexed
const LAUNCH_DAY = Number(import.meta.env.VITE_ATTENDANCE_START_DAY) || 1;

const SANDWICH_THRESHOLD_1 = Number(import.meta.env.VITE_SANDWICH_LEAVE_THRESHOLD_1) || 4;
const SANDWICH_REMOVE_1 = Number(import.meta.env.VITE_SANDWICH_SUNDAYS_TO_REMOVE_1) || 1;
const SANDWICH_THRESHOLD_2 = SANDWICH_THRESHOLD_1 * 2;
const SANDWICH_REMOVE_2 = SANDWICH_REMOVE_1 * 2;
const APPLY_SANDWICH = (import.meta.env.VITE_APPLY_SANDWICH_RULE || 'yes').toLowerCase() === 'yes';

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS = {
  present: { label: 'Present', bg: 'bg-emerald-100', text: 'text-emerald-700', dot: 'bg-emerald-500', border: 'border-emerald-200' },
  leave: { label: 'Leave', bg: 'bg-rose-100', text: 'text-rose-700', dot: 'bg-rose-500', border: 'border-rose-200' },
  sunday: { label: 'Sunday', bg: 'bg-slate-100', text: 'text-slate-500', dot: 'bg-slate-400', border: 'border-slate-200' },
  holiday: { label: 'Holiday', bg: 'bg-amber-100', text: 'text-amber-700', dot: 'bg-amber-500', border: 'border-amber-200' },
  future: { label: '', bg: 'bg-transparent', text: 'text-on-surface-variant', dot: '', border: 'border-outline-variant/10' },
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ── Circular Progress Ring ──────────────────────────────────────────────────
function CircularProgress({ percentage, size = 48, strokeWidth = 4.5, color = '#059669', label = '' }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Math.round(Number(percentage) || 0)));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex-shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#e2e8f0"
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
          fill="transparent"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-[11px] font-bold text-slate-800 leading-none">
          {clamped}%
        </span>
        {label ? (
          <span className="text-[7px] font-bold text-slate-400 uppercase tracking-tighter mt-0.5">
            {label}
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ── Summary bar chart ─────────────────────────────────────────────────────────
function SummaryChart({ counts, workHoursSummary, onOpenNoticeModal, noticeRequest }) {
  const [selectedCategory, setSelectedCategory] = useState(null);

  // Base working days and target working hours on employee's PRESENT days + Sundays (8 hours standard per Sunday)
  const presentDays = counts?.present ?? 0;
  const sundayDays = counts?.sunday ?? 0;
  const effectiveWorkingDays = workHoursSummary?.employeeWorkingDays ?? (presentDays + sundayDays);
  const targetWorkingMinutes = effectiveWorkingDays * 8 * 60;
  const targetWorkingHoursDisplay = `${Math.floor(targetWorkingMinutes / 60)}h ${String(targetWorkingMinutes % 60).padStart(2, '0')}m`;

  const actualMinutes = workHoursSummary?.employeeActualWorkingMinutes || 0;
  const actualWorkingHoursDisplay = workHoursSummary?.employeeActualWorkingHours || '0h 00m';

  const extraMins = Math.max(0, actualMinutes - targetWorkingMinutes);
  const extraHoursStr = extraMins > 0 ? `${Math.floor(extraMins / 60)}h ${String(extraMins % 60).padStart(2, '0')}m` : '';
  const hasExtra = extraMins > 0;

  const rawProgress = targetWorkingMinutes > 0 ? Math.round((actualMinutes / targetWorkingMinutes) * 100) : (effectiveWorkingDays === 0 ? 0 : 100);
  const displayProgressPercentage = rawProgress;
  const ringPercentage = Math.min(100, Math.max(0, rawProgress));

  const items = [
    { key: 'present', label: 'Present', count: counts.present, color: '#10b981', light: '#d1fae5' },
    { key: 'leave', label: 'Leave', count: counts.leave, color: '#f43f5e', light: '#ffe4e6' },
    { key: 'sunday', label: 'Sunday', count: counts.sunday, color: '#94a3b8', light: '#f1f5f9' },
    { key: 'holiday', label: 'Holiday', count: counts.holiday, color: '#f59e0b', light: '#fef3c7' },
  ];
  
  const barItems = items.filter(it => it.key !== 'sunday' && it.key !== 'holiday');
  const barTotal = barItems.reduce((s, i) => s + i.count, 0) || 1;

  const categoryConfig = {
    working: {
      title: 'Total Working Hours Log',
      badge: actualWorkingHoursDisplay,
      subtext: hasExtra
        ? `Target: ${targetWorkingHoursDisplay} (+${extraHoursStr} Extra)`
        : `Target: ${targetWorkingHoursDisplay} (${displayProgressPercentage}%)`,
      color: '#059669',
      bgLight: '#ecfbf6',
      borderLight: '#c6f3e4',
      textColor: '#064e3b',
      entries: workHoursSummary?.details?.working || []
    },
    not_working: {
      title: 'Not Working Log',
      badge: workHoursSummary?.totalNotWorkingHours || '0h 00m',
      subtext: 'Gaps / Inactive Time',
      color: '#e11d48',
      bgLight: '#fef2f4',
      borderLight: '#fed8df',
      textColor: '#881337',
      entries: workHoursSummary?.details?.notWorking || []
    },
    break: {
      title: 'Break Time Log',
      badge: workHoursSummary?.targetBreakHours
        ? `${workHoursSummary.totalBreakHours || '0h 00m'} / ${workHoursSummary.targetBreakHours}`
        : (workHoursSummary?.totalBreakHours || '0h 00m'),
      subtext: workHoursSummary?.targetBreakHours
        ? `Allocated: ${workHoursSummary.targetBreakHours} (${presentDays} days × 30m)`
        : 'Lunch & Tea Breaks',
      color: '#0284c7',
      bgLight: '#f0f9ff',
      borderLight: '#bae6fd',
      textColor: '#0369a1',
      entries: workHoursSummary?.details?.break || []
    },
    no_task: {
      title: 'No Task Log',
      badge: workHoursSummary?.totalNoTaskHours || '0h 00m',
      subtext: 'Awaiting Task Assignment',
      color: '#b45309',
      bgLight: '#fef9ee',
      borderLight: '#fdeecb',
      textColor: '#78350f',
      entries: workHoursSummary?.details?.noTask || []
    },
    permission: {
      title: 'Permission Hours Log',
      badge: workHoursSummary?.totalPermissionHours || '0h 00m',
      subtext: 'Approved Permission Time',
      color: '#6d28d9',
      bgLight: '#f7f5ff',
      borderLight: '#e4dcff',
      textColor: '#4c1d95',
      entries: workHoursSummary?.details?.permission || []
    }
  };

  return (
    <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm p-5 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-on-surface uppercase tracking-wide">Monthly Summary</h3>
          </div>
          <p className="text-[11px] text-slate-500 font-medium">8 Hours Standard / Working Day (Sundays included, Holidays excluded)</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {onOpenNoticeModal &&(!noticeRequest || ['Rejected', 'Withdrawn', 'Completed', 'Cancelled'].includes(noticeRequest.status)) && (
            <button
              type="button"
              onClick={onOpenNoticeModal}
              className="px-3 py-1 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-full font-bold text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-xs hover:shadow-sm hover:scale-105 active:scale-95 whitespace-nowrap shrink-0"
              title="Apply for Notice Period (2 Months Fixed Policy)"
            >
              <Icon name="event_repeat" size={14} className="text-white" />
              <span>Notice Request</span>
            </button>
          )} 

          {workHoursSummary && (
            <span
              className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-3 py-1 rounded-full flex items-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0"
              title="Actual Logged Hours (Tasks + No Task) / Target Working Hours"
            >
              <Icon name="schedule" size={14} className="text-emerald-600" />
              <span>Working Hours:</span>
              <strong className="text-emerald-900 font-extrabold">
                {actualWorkingHoursDisplay} / {targetWorkingHoursDisplay}
              </strong>
              {hasExtra && (
                <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5 ml-0.5" title={`Extra Working Hours: ${extraHoursStr}`}>
                  <Icon name="trending_up" size={11} className="text-emerald-700" />
                  <span>+{extraHoursStr} Extra</span>
                </span>
              )}
            </span>
          )}

          <span
            className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full whitespace-nowrap shrink-0"
            title="Total Working Days based on Present Days and Sundays"
          >
            Total Working Days: <strong className="text-slate-800">{effectiveWorkingDays}</strong>
            <span className="text-[10px] text-slate-500 font-normal ml-1">
              ({presentDays} Present + {sundayDays} Sun)
            </span>
            {workHoursSummary?.fullMonthWorkingDays ? (
              <span className="text-[10px] text-slate-400 font-normal ml-1">
                (Full Month: {workHoursSummary.fullMonthWorkingDays})
              </span>
            ) : null}
          </span>
        </div>
      </div>

      {/* Days Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {items.map(it => (
          <div
            key={it.key}
            className="rounded-lg p-3 flex flex-col gap-1"
            style={{ background: it.light }}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: it.color }}>{it.label}</span>
            <span className="text-2xl font-extrabold" style={{ color: it.color }}>{it.count}</span>
            <span className="text-[10px] text-slate-500 font-medium">days</span>
          </div>
        ))}
      </div>

      {/* Stacked bar */}
      <div className="space-y-1">
        <div className="flex h-5 w-full rounded-full overflow-hidden gap-0.5">
          {barItems.map(it => (
            it.count > 0 && (
              <div
                key={it.key}
                className="h-full transition-all duration-700"
                style={{ width: `${(it.count / barTotal) * 100}%`, background: it.color }}
                title={`${it.label}: ${it.count} days`}
              />
            )
          ))}
        </div>
        <div className="flex gap-4 flex-wrap mt-2">
          {barItems.map(it => (
            <div key={it.key} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: it.color }} />
              <span className="text-[11px] text-slate-600 font-medium">{it.label} ({Math.round((it.count / barTotal) * 100)}%)</span>
            </div>
          ))}
        </div>
      </div>

      {/* API-Calculated Work Hours Breakdown with Circular Progress UI */}
      {workHoursSummary && (
        <div className="pt-2 border-t border-outline-variant/15">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-on-surface uppercase tracking-wide">
                Working Hours Breakdown
              </h4>
            </div>
            <span className="text-xs text-slate-500 font-medium">
              Working Days: <strong className="text-slate-800">{presentDays} of {presentDays} days</strong> (Present Working Days)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {/* 1. TOTAL WORKING HOURS */}
            <div
              onClick={() => setSelectedCategory(selectedCategory === 'working' ? null : 'working')}
              className={`rounded-lg p-3 flex items-center justify-between gap-2 bg-[#ecfbf6] border transition-all cursor-pointer select-none ${
                selectedCategory === 'working'
                  ? 'border-[#10b981] ring-2 ring-[#10b981]/50 shadow-md scale-[1.01]'
                  : 'border-[#c6f3e4] hover:border-[#10b981]/60 hover:shadow-xs'
              }`}
              title="Click to view full Working Hours log"
            >
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#047857] whitespace-nowrap">
                    Total Working Hours
                  </span>
                  {selectedCategory === 'working' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse" />
                  )}
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-2xl font-extrabold text-[#064e3b] leading-tight">
                    {actualWorkingHoursDisplay}
                  </span>
                  {hasExtra && (
                    <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-200/80 border border-emerald-300 px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5" title={`Extra Working Hours: ${extraHoursStr}`}>
                      <Icon name="trending_up" size={11} className="text-emerald-700" />
                      +{extraHoursStr} Extra
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500 font-medium whitespace-nowrap flex-wrap">
                  <span>of {targetWorkingHoursDisplay}</span>
                  <span>({displayProgressPercentage}%)</span>
                </div>
              </div>

              {/* Circle-Based Progress UI */}
              <div className="shrink-0">
                <CircularProgress
                  percentage={ringPercentage}
                  size={42}
                  strokeWidth={4}
                  color="#10b981"
                  label={hasExtra ? 'MAX' : ''}
                />
              </div>
            </div>

            {/* 2. NOT WORKING */}
            <div
              onClick={() => setSelectedCategory(selectedCategory === 'not_working' ? null : 'not_working')}
              className={`rounded-lg p-3 flex flex-col gap-1 bg-[#fef2f4] border transition-all cursor-pointer select-none ${
                selectedCategory === 'not_working'
                  ? 'border-[#f43f5e] ring-2 ring-[#f43f5e]/50 shadow-md scale-[1.01]'
                  : 'border-[#fed8df] hover:border-[#f43f5e]/60 hover:shadow-xs'
              }`}
              title="Click to view full Not Working log"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#e11d48] whitespace-nowrap">
                  Not Working
                </span>
                {selectedCategory === 'not_working' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f43f5e] animate-pulse" />
                )}
              </div>
              <span className="text-2xl font-extrabold text-[#881337] leading-tight">
                {workHoursSummary.totalNotWorkingHours || '0h 00m'}
              </span>
              <span className="text-[10px] text-slate-500 font-medium truncate">
                Gaps / Inactive Time
              </span>
            </div>

            {/* 3. BREAK */}
            {(() => {
              const actualBreakMins = workHoursSummary.totalBreakMinutes || 0;
              const targetBreakMins = workHoursSummary.targetBreakMinutes ?? (presentDays * 30);
              const targetBreakHoursDisplay = workHoursSummary.targetBreakHours || `${Math.floor(targetBreakMins / 60)}h ${String(targetBreakMins % 60).padStart(2, '0')}m`;
              const breakProgress = targetBreakMins > 0 ? Math.round((actualBreakMins / targetBreakMins) * 100) : 0;
              const isOverBreak = actualBreakMins > targetBreakMins;
              const diffMins = Math.abs(actualBreakMins - targetBreakMins);
              const diffStr = `${Math.floor(diffMins / 60)}h ${String(diffMins % 60).padStart(2, '0')}m`;

              return (
                <div
                  onClick={() => setSelectedCategory(selectedCategory === 'break' ? null : 'break')}
                  className={`rounded-lg p-3 flex flex-col gap-1 bg-[#f0f9ff] border transition-all cursor-pointer select-none ${
                    selectedCategory === 'break'
                      ? 'border-[#0284c7] ring-2 ring-[#0284c7]/50 shadow-md scale-[1.01]'
                      : 'border-[#bae6fd] hover:border-[#0284c7]/60 hover:shadow-xs'
                  }`}
                  title={`Click to view full Breaks log. Standard: 30m / present day (${presentDays} days = ${targetBreakHoursDisplay})`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#0284c7] whitespace-nowrap">
                      Break
                    </span>
                    {selectedCategory === 'break' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] animate-pulse" />
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-2xl font-extrabold text-[#0369a1] leading-tight">
                      {workHoursSummary.totalBreakHours || '0h 00m'}
                    </span>
                    {isOverBreak && (
                      <span className="text-[10px] font-extrabold text-rose-700 bg-rose-100 border border-rose-300 px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5" title={`Exceeded allocated break by ${diffStr}`}>
                        +{diffStr}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-slate-500 font-medium whitespace-nowrap flex-wrap">
                    <span>of {targetBreakHoursDisplay}</span>
                    <span>({breakProgress}%)</span>
                  </div>
                </div>
              );
            })()}

            {/* 4. NO TASK */}
            <div
              onClick={() => setSelectedCategory(selectedCategory === 'no_task' ? null : 'no_task')}
              className={`rounded-lg p-3 flex flex-col gap-1 bg-[#fef9ee] border transition-all cursor-pointer select-none ${
                selectedCategory === 'no_task'
                  ? 'border-[#f59e0b] ring-2 ring-[#f59e0b]/50 shadow-md scale-[1.01]'
                  : 'border-[#fdeecb] hover:border-[#f59e0b]/60 hover:shadow-xs'
              }`}
              title="Click to view full No Task log"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#b45309] whitespace-nowrap">
                  No Task
                </span>
                {selectedCategory === 'no_task' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b] animate-pulse" />
                )}
              </div>
              <span className="text-2xl font-extrabold text-[#78350f] leading-tight">
                {workHoursSummary.totalNoTaskHours || '0h 00m'}
              </span>
              <span className="text-[10px] text-slate-500 font-medium truncate">
                Awaiting task assignment
              </span>
            </div>

            {/* 5. PERMISSION */}
            <div
              onClick={() => setSelectedCategory(selectedCategory === 'permission' ? null : 'permission')}
              className={`rounded-lg p-3 flex flex-col gap-1 bg-[#f7f5ff] border transition-all cursor-pointer select-none ${
                selectedCategory === 'permission'
                  ? 'border-[#7c3aed] ring-2 ring-[#7c3aed]/50 shadow-md scale-[1.01]'
                  : 'border-[#e4dcff] hover:border-[#7c3aed]/60 hover:shadow-xs'
              }`}
              title="Click to view full Permission log"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6d28d9] whitespace-nowrap">
                  Permission
                </span>
                {selectedCategory === 'permission' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#7c3aed] animate-pulse" />
                )}
              </div>
              <span className="text-2xl font-extrabold text-[#4c1d95] leading-tight">
                {workHoursSummary.totalPermissionHours || '0h 00m'}
              </span>
              <span className="text-[10px] text-slate-500 font-medium truncate">
                Approved permission time
              </span>
            </div>
          </div>

          {/* ── Detailed Table for Clicked Particular Category ────── */}
          {selectedCategory && (
            <div className="mt-3.5 bg-white rounded-xl border border-outline-variant/30 overflow-hidden shadow-sm animate-fadeIn">
              <div className="px-4 py-3 border-b border-outline-variant/20 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: categoryConfig[selectedCategory]?.color }}
                  />
                  <h4 className="text-xs sm:text-sm font-bold text-slate-800 uppercase tracking-wide">
                    {categoryConfig[selectedCategory]?.title}
                  </h4>
                  <span
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                    style={{
                      background: categoryConfig[selectedCategory]?.bgLight,
                      color: categoryConfig[selectedCategory]?.textColor,
                      border: `1px solid ${categoryConfig[selectedCategory]?.borderLight}`
                    }}
                  >
                    {categoryConfig[selectedCategory]?.badge}
                  </span>
                  {selectedCategory === 'working' && hasExtra && (
                    <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-2xs">
                      <Icon name="trending_up" size={13} className="text-emerald-700" />
                      <span>Extra: +{extraHoursStr}</span>
                    </span>
                  )}
                  <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
                    ({categoryConfig[selectedCategory]?.entries?.length || 0} {categoryConfig[selectedCategory]?.entries?.length === 1 ? 'record' : 'records'})
                  </span>
                </div>
                <button
                  onClick={() => setSelectedCategory(null)}
                  className="px-2 py-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold"
                  title="Close table"
                >
                  <Icon name="close" size={15} />
                  <span>Close</span>
                </button>
              </div>

              {categoryConfig[selectedCategory]?.entries?.length > 0 ? (
                <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                  <table className="w-full text-left text-xs min-w-[760px]">
                    <thead className="bg-slate-50/90 text-slate-500 font-bold uppercase text-[10px] tracking-wider border-b border-outline-variant/20 sticky top-0 z-10 backdrop-blur-xs">
                      <tr>
                        <th className="py-2.5 px-3 w-12 text-center align-middle">#</th>
                        <th className="py-2.5 px-3 w-28 text-left align-middle whitespace-nowrap">Date</th>
                        <th className="py-2.5 px-3 text-left align-middle min-w-[260px]">Task Details</th>
                        {(selectedCategory === 'working' || selectedCategory === 'no_task') && (
                          <th className="py-2.5 px-3 text-left align-middle min-w-[150px]">Project</th>
                        )}
                        <th className="py-2.5 px-3 w-40 text-left align-middle whitespace-nowrap">Time Window</th>
                        <th className="py-2.5 px-3 w-24 text-left align-middle whitespace-nowrap">Duration</th>
                        <th className="py-2.5 px-3 w-24 text-center align-middle whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/15 text-slate-700 font-medium">
                      {categoryConfig[selectedCategory].entries.map((item, idx) => (
                        <tr
                          key={item.id || idx}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-2.5 px-3 text-center text-slate-400 text-[11px] align-middle">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap text-left align-middle">
                            {item.date || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-left align-middle min-w-[260px]">
                            <div className="font-semibold text-slate-800 text-left min-w-[240px] max-w-md leading-relaxed whitespace-normal break-words" title={item.taskDetails || item.title}>
                              {item.taskDetails || item.title || '-'}
                            </div>
                          </td>
                          {(selectedCategory === 'working' || selectedCategory === 'no_task') && (
                            <td className="py-2.5 px-3 text-slate-600 text-left align-middle min-w-[150px]">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium inline-block max-w-[180px] truncate" title={item.project || item.projectName}>
                                {item.project || item.projectName || '-'}
                              </span>
                            </td>
                          )}
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px] text-left align-middle">
                            {item.startTime && item.startTime !== '-' ? `${item.startTime} - ${item.endTime}` : (item.startTime || '-')}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-bold text-left align-middle" style={{ color: categoryConfig[selectedCategory]?.textColor }}>
                            {item.duration || '0h 00m'}
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.status === 'Completed' || item.status === 'Approved'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : (item.status === 'In Progress' || item.status === 'Running'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200')
                            }`}>
                              {item.status || 'Logged'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-10 text-center text-slate-400 flex flex-col items-center justify-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600">
                    No {categoryConfig[selectedCategory]?.title.toLowerCase()} records found for this period.
                  </span>
                  <span className="text-[11px] text-slate-400">
                    All logs for this category will automatically appear here.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
function Attendance() {
  const toast = useToast();
  const { employeeId } = useParams();
  const navigate = useNavigate();

  const today = useMemo(() => new Date(), []);
  const [employee, setEmployee] = useState(null);
  const [holidaysList, setHolidaysList] = useState([]);
  const [workHoursSummary, setWorkHoursSummary] = useState(null);
  const [noticeRequestData, setNoticeRequestData] = useState(null);
  const [isNoticeModalOpen, setIsNoticeModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Dynamic start boundaries based on launch config and employee joining date
  const { startYear, startMonth, startDay } = useMemo(() => {
    if (!employee || !employee.joiningDate) {
      return { startYear: LAUNCH_YEAR, startMonth: LAUNCH_MONTH, startDay: LAUNCH_DAY };
    }

    const joinDate = new Date(employee.joiningDate);
    if (isNaN(joinDate.getTime())) {
      return { startYear: LAUNCH_YEAR, startMonth: LAUNCH_MONTH, startDay: LAUNCH_DAY };
    }

    const joinYear = joinDate.getFullYear();
    const joinMonth = joinDate.getMonth(); // 0-indexed
    const joinDay = joinDate.getDate();

    const launchOffset = LAUNCH_YEAR * 10000 + LAUNCH_MONTH * 100 + LAUNCH_DAY;
    const joinOffset = joinYear * 10000 + joinMonth * 100 + joinDay;

    if (joinOffset > launchOffset) {
      return { startYear: joinYear, startMonth: joinMonth, startDay: joinDay };
    }
    return { startYear: LAUNCH_YEAR, startMonth: LAUNCH_MONTH, startDay: LAUNCH_DAY };
  }, [employee]);

  useEffect(() => {
    if (!employee) return;
    const currentViewDate = new Date(viewYear, viewMonth, 1);
    const startViewDate = new Date(startYear, startMonth, 1);
    if (currentViewDate < startViewDate) {
      setViewMonth(startMonth);
      setViewYear(startYear);
    }
  }, [employee, startYear, startMonth]);


  useEffect(() => {
    let isCancelled = false;
    const fetchData = async () => {
      try {
        if (!employee || (employee._id && employeeId && employee._id !== employeeId)) {
          setIsLoading(true);
        }

        // Fetch Holidays, monthly attendance, and notice requests concurrently
        const [holRes, attRes, noticeRes] = await Promise.all([
          getHolidays(),
          getMyAttendance({
            month: viewMonth + 1,
            year: viewYear,
            employeeId
          }),
          !employeeId ? getEmployeeNoticeRequests().catch(() => ({ success: false, data: [] })) : Promise.resolve(null)
        ]);

        if (isCancelled) return;

        if (holRes && holRes.success) {
          const mapped = (holRes.holidays || []).map(h => ({
            id: h._id,
            holidayName: h.holidayName,
            holidayDate: h.holidayDate ? h.holidayDate.split('T')[0] : ""
          }));
          setHolidaysList(mapped);
        }

        if (attRes) {
          if (attRes.employee) {
            setEmployee(attRes.employee);
          }
          setWorkHoursSummary(attRes.workHoursSummary || attRes.summary || attRes.employee?.workHoursSummary || null);
        }

        if (noticeRes?.success && Array.isArray(noticeRes.data)) {
          const activeOrPending = noticeRes.data.find(r => r.status === 'Pending' || r.status === 'Approved') || noticeRes.data[0] || null;
          setNoticeRequestData(activeOrPending);
        }
      } catch (err) {
        console.error("Error fetching attendance data:", err);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      isCancelled = true;
    };
  }, [employeeId, viewMonth, viewYear]);

  const handleRefresh = async () => {
    try {
      setIsRefreshing(true);
      const [holRes, attRes, noticeRes] = await Promise.all([
        getHolidays(),
        getMyAttendance({
          month: viewMonth + 1,
          year: viewYear,
          employeeId
        }),
        !employeeId ? getEmployeeNoticeRequests().catch(() => ({ success: false, data: [] })) : Promise.resolve(null)
      ]);

      if (holRes && holRes.success) {
        const mapped = (holRes.holidays || []).map(h => ({
          id: h._id,
          holidayName: h.holidayName,
          holidayDate: h.holidayDate ? h.holidayDate.split('T')[0] : ""
        }));
        setHolidaysList(mapped);
      }

      if (attRes) {
        if (attRes.employee) {
          setEmployee(attRes.employee);
        }
        setWorkHoursSummary(attRes.workHoursSummary || attRes.summary || attRes.employee?.workHoursSummary || null);
      }

      if (noticeRes?.success && Array.isArray(noticeRes.data)) {
        const activeOrPending = noticeRes.data.find(r => r.status === 'Pending' || r.status === 'Approved') || noticeRes.data[0] || null;
        setNoticeRequestData(activeOrPending);
      }
    } catch (err) {
      console.error("Error refreshing attendance:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleWithdrawNotice = async () => {
    if (!noticeRequestData?._id) return;
    if (!window.confirm('Are you sure you want to withdraw your notice request?')) return;
    try {
      const res = await withdrawNoticeRequest(noticeRequestData._id);
      if (res?.success) {
        toast.success(res.message || 'Notice request withdrawn successfully.');
        handleRefresh();
      } else {
        toast.error(res?.message || 'Failed to withdraw notice request.');
      }
    } catch (err) {
      console.error('Withdraw error:', err);
      toast.error(err.response?.data?.message || 'Failed to withdraw request.');
    }
  };

  const years = useMemo(() => {
    const list = [];
    const currentYear = today.getFullYear();
    for (let y = startYear; y <= currentYear; y++) {
      list.push(y);
    }
    return list;
  }, [today, startYear]);

  const getYYYYMMDD = (year, month, day) => {
    const y = year;
    const m = String(month + 1).padStart(2, '0');
    const d = String(day).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Generate attendance data
  const attendance = useMemo(() => {
    if (!employee) return {};
    const records = {};
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    
    const effectiveStartDate = new Date(startYear, startMonth, startDay);
    effectiveStartDate.setHours(0, 0, 0, 0);

    // We want today's date at midnight for comparison
    const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(viewYear, viewMonth, d);
      date.setHours(0, 0, 0, 0);
      const dateStr = getYYYYMMDD(viewYear, viewMonth, d);
      const dayOfWeek = date.getDay(); // 0 = Sunday
      
      const isBeforeStart = date < effectiveStartDate;
      const isFuture = date > todayMidnight;

      // Check DB attendance
      const dbRecord = employee.attendance?.find(att => att.date === dateStr);
      const holiday = holidaysList.find(h => h.holidayDate === dateStr);

      if (isBeforeStart) {
        records[d] = 'future';
      } else if (holiday) {
        records[d] = 'holiday';
      } else if (dayOfWeek === 0) {
        records[d] = 'sunday';
      } else if (dbRecord) {
        if (dbRecord.status === 'Present' || dbRecord.loginTime) {
          records[d] = 'present';
        } else if (dbRecord.status === 'Leave' || dbRecord.status === 'Absent') {
          records[d] = 'leave';
        } else {
          records[d] = 'leave';
        }
      } else if (isFuture) {
        records[d] = 'future';
      } else {
        records[d] = 'leave';
      }
    }

    // Apply sandwich rule
    if (APPLY_SANDWICH) {
      const segments = [];
      let currentSegment = [];

      for (let d = 1; d <= daysInMonth; d++) {
        if (records[d] === 'leave' || records[d] === 'sunday' || records[d] === 'holiday') {
          currentSegment.push(d);
        } else {
          if (currentSegment.length > 0) {
            segments.push(currentSegment);
            currentSegment = [];
          }
        }
      }
      if (currentSegment.length > 0) {
        segments.push(currentSegment);
      }

      segments.forEach(segment => {
        const leaveDays = segment.filter(day => records[day] === 'leave');
        const sundayDays = segment.filter(day => records[day] === 'sunday');
        const L = leaveDays.length;

        if (L >= SANDWICH_THRESHOLD_2) {
          sundayDays.slice(0, SANDWICH_REMOVE_2).forEach(day => {
            records[day] = 'leave';
          });
        } else if (L >= SANDWICH_THRESHOLD_1) {
          sundayDays.slice(0, SANDWICH_REMOVE_1).forEach(day => {
            records[day] = 'leave';
          });
        }
      });
    }

    return records;
  }, [employee, viewYear, viewMonth, holidaysList, today, startYear, startMonth, startDay]);

  // Calendar grid
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun

  // Count summary
  const counts = useMemo(() => {
    const c = { present: 0, leave: 0, absent: 0, sunday: 0, holiday: 0, future: 0 };
    Object.values(attendance).forEach(s => { if (c[s] !== undefined) c[s]++; });
    return c;
  }, [attendance]);

  // Navigate months
  const prevMonth = () => {
    if (viewYear === startYear && viewMonth === startMonth) return;
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    const now = new Date();
    if (viewYear > now.getFullYear() || (viewYear === now.getFullYear() && viewMonth >= now.getMonth())) return;
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();
  const isStartMonth = viewYear === startYear && viewMonth === startMonth;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-2">
          <Icon name="sync" size={48} className="text-primary animate-spin" />
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="space-y-6 flex flex-col items-center justify-center py-24">
        <Icon name="person_off" size={56} className="text-on-surface-variant/40" />
        <p className="text-on-surface-variant font-semibold text-body-lg">Employee not found.</p>
        <button
          onClick={() => navigate(employeeId ? '/admin/employees' : '/employees/dashboard')}
          className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 transition-all cursor-pointer"
        >
          {employeeId ? 'Back to Employees' : 'Back to Dashboard'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* ── Page header ──────────────────────────────────────── */}
      <div className="flex justify-between items-center gap-3 w-full">
        {/* Employee info */}
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-headline-lg font-headline-lg text-on-surface leading-tight">My Attendance</h2>
              <FrequentlyAccessedStar
                name="Attendance"
                path="/employees/attendance"
                icon="event_available"
                size={22}
              />
            </div>
            <p className="text-body-md text-on-surface-variant mt-1">
              Track your daily attendance logs, view monthly summary stats, and review the company leave policy.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-3.5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            title="Refresh Attendance Data"
          >
            <Icon name="sync" size={18} className={isRefreshing ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => setIsPolicyModalOpen(true)}
            className="px-4 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Icon name="info" size={18} />
            Leave Policy
          </button>
        </div>
      </div>

      {/* ── Notice Period Banner (if employee applied or active) ── */}
      {noticeRequestData && (
        <NoticePeriodBanner
          noticeRequest={noticeRequestData}
          employeeStatus={employee?.status}
          onWithdrawClick={handleWithdrawNotice}
        />
      )}

      {/* ── Summary chart ─────────────────────────────────────── */}
      <SummaryChart
        counts={counts}
        workHoursSummary={workHoursSummary}
        onOpenNoticeModal={() => setIsNoticeModalOpen(true)}
        noticeRequest={noticeRequestData}
      />

      {/* ── Calendar header ───────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between border-b border-outline-variant/20 bg-surface-container/30">
          <button
            onClick={prevMonth}
            disabled={isStartMonth}
            className="p-1.5 rounded-lg hover:bg-surface-container transition-colors cursor-pointer text-on-surface-variant hover:text-on-surface flex items-center disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <Icon name="chevron_left" size={20} />
          </button>

          <div className="flex items-center gap-2">
            {/* Month Dropdown Selector */}
            <select
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
              className="px-3 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-sm text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer shadow-sm hover:border-outline-variant/60 transition-colors"
            >
              {MONTH_NAMES.map((monthName, index) => {
                const isFuture = viewYear === today.getFullYear() && index > today.getMonth();
                const isBeforeStart = viewYear === startYear && index < startMonth;
                return (
                  <option key={index} value={index} disabled={isFuture || isBeforeStart}>
                    {monthName}
                  </option>
                );
              })}
            </select>

            {/* Year Dropdown Selector */}
            <select
              value={viewYear}
              onChange={(e) => {
                const selectedYr = Number(e.target.value);
                setViewYear(selectedYr);
                if (selectedYr === today.getFullYear() && viewMonth > today.getMonth()) {
                  setViewMonth(today.getMonth());
                }
                if (selectedYr === startYear && viewMonth < startMonth) {
                  setViewMonth(startMonth);
                }
              }}
              className="px-3 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-sm text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer shadow-sm hover:border-outline-variant/60 transition-colors"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={nextMonth}
            disabled={isCurrentMonth}
            className="p-1.5 rounded-lg hover:bg-surface-container transition-colors cursor-pointer text-on-surface-variant hover:text-on-surface flex items-center disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <Icon name="chevron_right" size={20} />
          </button>
        </div>

        {/* Day-of-week headers */}
        <div className="grid grid-cols-7 border-b border-outline-variant/20">
          {DAY_NAMES.map((d, i) => (
            <div
              key={d}
              className={`py-2 text-center text-[11px] font-bold uppercase tracking-wider ${i === 0 ? 'text-slate-400' : 'text-on-surface-variant'}`}
            >
              {d}
            </div>
          ))}
        </div>

        {/* Calendar cells */}
        <div className="grid grid-cols-7">
          {/* Empty cells before month start */}
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`empty-${i}`} className="aspect-square border-b border-r border-outline-variant/10 last:border-r-0" />
          ))}

          {/* Day cells */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const status = attendance[day] || 'future';
            const cfg = STATUS[status];
            const isToday = viewYear === today.getFullYear() && viewMonth === today.getMonth() && day === today.getDate();
            
            const dateStr = getYYYYMMDD(viewYear, viewMonth, day);
            const holiday = holidaysList.find(h => h.holidayDate === dateStr);
            const holidayName = holiday ? holiday.holidayName : null;
            const record = employee.attendance?.find(att => att.date === dateStr);

            const col = (firstDayOfWeek + i) % 7; // 0=Sun
            const isLastCol = col === 6;

            return (
              <div
                key={day}
                className={`
                  relative aspect-square flex flex-col items-center justify-center gap-1 p-1
                  border-b border-r ${isLastCol ? 'border-r-0' : ''} border-outline-variant/10
                  ${status !== 'future' ? cfg.bg : ''}
                  transition-colors group
                `}
                title={status === 'holiday' ? holidayName : cfg.label}
              >
                <span className={`
                  text-sm font-bold leading-none
                  ${isToday ? 'w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center text-xs' : cfg.text}
                `}>
                  {day}
                </span>

                {/* Status label (hide on tiny screens) */}
                {status !== 'future' && (
                  <span
                    className={`hidden sm:block text-[8px] font-bold uppercase tracking-wide ${cfg.text} leading-tight text-center max-w-full px-0.5`}
                  >
                    {status === 'holiday' ? (
                      <>
                        <span className="block text-[7px] opacity-75">Holiday</span>
                        <span className="block truncate max-w-full font-extrabold" title={holidayName}>{holidayName}</span>
                      </>
                    ) : (
                      cfg.label
                    )}
                  </span>
                )}

                {status === 'present' && record && (
                  <div className="hidden sm:flex flex-col items-center gap-0.5 mt-1 text-[9px] font-bold text-emerald-800/95 leading-none">
                    <span>Login: {record.loginTime || '—'}</span>
                    <span>Logout: {record.logoutTime || '—'}</span>
                    {record.timingDiff && record.logoutTime && (
                      <span
                        className={`mt-0.5 px-1 py-0.5 rounded text-[8px] font-black leading-none ${
                          record.timingDiff.status === 'surplus'
                            ? 'bg-emerald-200 text-emerald-900 border border-emerald-400'
                            : record.timingDiff.status === 'deficit'
                            ? 'bg-rose-200 text-rose-900 border border-rose-400'
                            : 'bg-slate-200 text-slate-800 border border-slate-300'
                        }`}
                        title={
                          record.timingDiff.isCompensated
                            ? `Shift fulfilled with ${record.timingDiff.permissionMinutes}m approved permission`
                            : `Shift Difference: ${record.timingDiff.diffText}`
                        }
                      >
                        {record.timingDiff.diffText}
                      </span>
                    )}
                  </div>
                )}

                {/* Holiday tooltip dot */}
                {status === 'holiday' && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Legend ────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-3">
        {Object.entries(STATUS).filter(([k]) => k !== 'future').map(([key, cfg]) => (
          <div key={key} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${cfg.border} ${cfg.bg}`}>
            <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
            <span className={`text-xs font-semibold ${cfg.text}`}>{cfg.label}</span>
          </div>
        ))}
      </div>

      {/* Leave Policy Modal */}
      {isPolicyModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsPolicyModalOpen(false)} />
          
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="info" size={22} className="text-primary" />
                Company Leave Policy
              </h3>
              <button
                onClick={() => setIsPolicyModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm text-on-surface-variant leading-relaxed">
              {APPLY_SANDWICH ? (
                <div className="space-y-2">
                  <h4 className="font-bold text-on-surface text-xs uppercase tracking-wider text-primary">Sandwich Rule Policy</h4>
                  <p className="text-xs bg-slate-50 p-3 rounded-lg border border-slate-100 italic text-on-surface">
                    "If continue {SANDWICH_THRESHOLD_1} day leave in working {SANDWICH_REMOVE_1} day Sunday remove, if {SANDWICH_THRESHOLD_2} days {SANDWICH_REMOVE_2} days remove in leave"
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <h4 className="font-bold text-on-surface text-xs uppercase tracking-wider text-primary">Leave Policy</h4>
                  <p className="text-xs bg-slate-50 p-3 rounded-lg border border-slate-100 italic text-on-surface">
                    Standard leave rules apply. No sandwich rule policy is active.
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end bg-surface-container-low/40">
              <button
                onClick={() => setIsPolicyModalOpen(false)}
                className="px-5 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10"
              >
                Close Policy
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Employee Notice Modal Popup (2 Months Fixed Duration) ── */}
      <EmployeeNoticeModal
        isOpen={isNoticeModalOpen}
        onClose={() => setIsNoticeModalOpen(false)}
        onSuccess={() => {
          handleRefresh();
        }}
      />
    </div>
  );
}

export default Attendance;
