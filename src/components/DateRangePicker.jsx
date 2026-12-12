import React, { useState, useEffect, useRef } from 'react';
import Icon from './Icon';

// Date Helper Functions
const parseDateLocal = (str) => {
  if (!str) return null;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const formatDateLocal = (date) => {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getCalendarDays = (year, month) => {
  const days = [];
  const firstDay = new Date(year, month, 1);
  const startDayOfWeek = firstDay.getDay();

  const totalDays = new Date(year, month + 1, 0).getDate();
  const prevMonthTotalDays = new Date(year, month, 0).getDate();

  // Previous month trailing days
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const day = prevMonthTotalDays - i;
    const date = new Date(year, month - 1, day);
    days.push({
      date,
      dayNum: day,
      isCurrentMonth: false,
    });
  }

  // Current month days
  for (let i = 1; i <= totalDays; i++) {
    const date = new Date(year, month, i);
    days.push({
      date,
      dayNum: i,
      isCurrentMonth: true,
    });
  }

  // Next month leading days (to complete 6 calendar weeks / 42 days grid)
  const remaining = 42 - days.length;
  for (let i = 1; i <= remaining; i++) {
    const date = new Date(year, month + 1, i);
    days.push({
      date,
      dayNum: i,
      isCurrentMonth: false,
    });
  }

  return days;
};

const DateRangePicker = ({ startDateStr, endDateStr, onChange, className = '', align = 'left' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [popupAlign, setPopupAlign] = useState(align);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [hoveredDateStr, setHoveredDateStr] = useState('');
  const containerRef = useRef(null);

  // Auto-detect horizontal alignment based on viewport boundary
  useEffect(() => {
    if (isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const windowWidth = window.innerWidth;
      if (align === 'right' || windowWidth - rect.left < 330 || rect.right > windowWidth - 20) {
        setPopupAlign('right');
      } else {
        setPopupAlign('left');
      }
    }
  }, [isOpen, align]);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Update view to match current startDate selection
  useEffect(() => {
    if (startDateStr) {
      const d = parseDateLocal(startDateStr);
      if (d) {
        setCurrentYear(d.getFullYear());
        setCurrentMonth(d.getMonth());
      }
    }
  }, [startDateStr]);

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleDateClick = (date) => {
    if (date.getDay() === 0) return; // Prevent selecting Sundays
    const clickedStr = formatDateLocal(date);
    if (!startDateStr || (startDateStr && endDateStr)) {
      onChange(clickedStr, '');
      setHoveredDateStr('');
    } else {
      if (clickedStr < startDateStr) {
        onChange(clickedStr, '');
        setHoveredDateStr('');
      } else {
        onChange(startDateStr, clickedStr);
        setHoveredDateStr('');
        setIsOpen(false);
      }
    }
  };

  const handleClearDates = (e) => {
    e.stopPropagation();
    onChange('', '');
    setHoveredDateStr('');
  };

  const calendarDays = getCalendarDays(currentYear, currentMonth);

  const formatDisplayDate = (str) => {
    if (!str) return '';
    const parts = str.split('-');
    if (parts.length !== 3) return str;
    const [y, m, d] = parts;
    return `${d}-${m}-${y}`;
  };

  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  const years = [];
  const startY = new Date().getFullYear() - 10;
  const endY = new Date().getFullYear() + 5;
  for (let y = startY; y <= endY; y++) {
    years.push(y);
  }

  return (
    <div className={`relative w-full ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full h-10 sm:h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2 text-xs font-semibold text-on-surface hover:border-primary/50 transition-all focus:outline-none cursor-pointer"
      >
        <Icon name="calendar_today" size={18} className="text-on-surface-variant flex-shrink-0 mr-2" />

        <div className="flex-1 flex items-center justify-between min-w-0 pr-2">
          {startDateStr ? (
            <>
              <span className="truncate">{formatDisplayDate(startDateStr)}</span>
              <span className="mx-1.5 text-on-surface-variant/50">→</span>
              <span className="truncate text-right">{endDateStr ? formatDisplayDate(endDateStr) : 'End Date'}</span>
            </>
          ) : (
            <span className="text-on-surface-variant/60">Select Date Range</span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {(startDateStr || endDateStr) && (
            <span
              onClick={handleClearDates}
              className="p-1 text-on-surface-variant/60 hover:text-error hover:bg-error/10 rounded-full transition-colors cursor-pointer"
              title="Clear dates"
            >
              <Icon name="close" size={15} />
            </span>
          )}
          <span
            className="material-symbols-outlined text-[18px] text-on-surface-variant transition-transform duration-200"
            style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0)' }}
          >
            arrow_drop_down
          </span>
        </div>
      </button>

      {isOpen && (
        <div
          className={`absolute top-full mt-1.5 ${popupAlign === 'right' ? 'right-0 left-auto' : 'left-0 right-auto'
            } bg-white dark:bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-2xl p-4 z-50 w-[290px] sm:w-[320px] max-w-[calc(100vw-32px)] animate-in fade-in slide-in-from-top-2 duration-150`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-1 mb-3">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-surface-container-high text-on-surface-variant transition-colors cursor-pointer"
                title="Previous Month"
              >
                <Icon name="chevron_left" size={18} />
              </button>
              <div className="flex items-center gap-0.5 font-bold text-xs text-on-surface">
                <select
                  value={currentMonth}
                  onChange={(e) => setCurrentMonth(Number(e.target.value))}
                  className="bg-transparent text-xs font-bold text-on-surface focus:outline-none cursor-pointer py-1 px-1 rounded hover:bg-surface-container-high transition-colors"
                >
                  {months.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={currentYear}
                  onChange={(e) => setCurrentYear(Number(e.target.value))}
                  className="bg-transparent text-xs font-bold text-on-surface focus:outline-none cursor-pointer py-1 px-1 rounded hover:bg-surface-container-high transition-colors"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-surface-container-high text-on-surface-variant transition-colors cursor-pointer"
                title="Next Month"
              >
                <Icon name="chevron_right" size={18} />
              </button>
            </div>

            {/* Clear Button on Top-Right */}
            {(startDateStr || endDateStr) && (
              <button
                type="button"
                onClick={handleClearDates}
                className="px-2 py-1 text-[11px] font-bold text-white bg-red-500 hover:bg-red-600 rounded-md transition-all cursor-pointer flex items-center gap-0.5 shadow-sm"
                title="Clear dates"
              >
                <Icon name="close" size={13} />
                Clear
              </button>
            )}
          </div>

          {/* Weekdays Header */}
          <div className="grid grid-cols-7 gap-y-1 mb-1 text-center text-on-surface-variant/70 text-[11px] font-bold uppercase tracking-wider">
            <div>Su</div>
            <div>Mo</div>
            <div>Tu</div>
            <div>We</div>
            <div>Th</div>
            <div>Fr</div>
            <div>Sa</div>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {calendarDays.map((dayObj, index) => {
              const dStr = formatDateLocal(dayObj.date);
              const isToday = formatDateLocal(new Date()) === dStr;
              const isStart = startDateStr === dStr;
              const isEnd = endDateStr === dStr;
              const hasRange = startDateStr && endDateStr;
              const isInRange = hasRange && dStr > startDateStr && dStr < endDateStr;

              // Hover range calculation
              const isHoverRange =
                startDateStr && !endDateStr && hoveredDateStr && dStr > startDateStr && dStr < hoveredDateStr;
              const isHoveredEnd = startDateStr && !endDateStr && hoveredDateStr === dStr;

              // Connectors
              const showLeftConnector = (isInRange || isEnd || isHoverRange || isHoveredEnd) && !isStart;
              const showRightConnector =
                (isInRange || isStart || isHoverRange) && !isEnd && (hasRange || hoveredDateStr);

              const isSunday = dayObj.date.getDay() === 0;

              return (
                <div
                  key={index}
                  className={`relative h-9 w-full flex items-center justify-center select-none ${isSunday ? 'cursor-not-allowed opacity-30' : 'cursor-pointer'
                    }`}
                  onClick={() => !isSunday && handleDateClick(dayObj.date)}
                  onMouseEnter={() => !isSunday && startDateStr && !endDateStr && setHoveredDateStr(dStr)}
                >
                  {/* Connector Background */}
                  {!isSunday && showLeftConnector && (
                    <div
                      className={`absolute left-0 right-1/2 top-1 bottom-1 ${isHoverRange || isHoveredEnd ? 'bg-primary-fixed/40' : 'bg-primary-fixed/60'
                        }`}
                    />
                  )}
                  {!isSunday && showRightConnector && (
                    <div
                      className={`absolute left-1/2 right-0 top-1 bottom-1 ${isHoverRange || isStart ? 'bg-primary-fixed/40' : 'bg-primary-fixed/60'
                        }`}
                    />
                  )}

                  {/* Day Number Circle */}
                  <div
                    className={`
                    w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-full text-xs font-bold transition-all relative z-10
                    ${isStart || isEnd ? 'bg-primary text-white shadow-sm scale-105' : ''}
                    ${!isStart && !isEnd && isToday ? 'border border-primary text-primary' : ''}
                    ${!isStart && !isEnd && !isToday && dayObj.isCurrentMonth ? 'text-on-surface' : ''}
                    ${!isStart && !isEnd && !isToday && !dayObj.isCurrentMonth ? 'text-on-surface-variant/30' : ''}
                    ${isInRange ? 'text-[#0040a2]' : ''}
                    ${isHoverRange || isHoveredEnd ? 'text-[#0040a2]' : ''}
                    ${!isSunday && !isStart && !isEnd && dayObj.isCurrentMonth ? 'hover:bg-surface-container-high/60' : ''}
                    ${!isSunday && !isStart && !isEnd && !dayObj.isCurrentMonth ? 'hover:bg-surface-container-high/30' : ''}
                  `}
                  >
                    {dayObj.dayNum}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default DateRangePicker;
