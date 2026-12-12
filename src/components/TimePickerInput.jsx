import React, { useState, useEffect, useRef } from "react";
import Icon from "./Icon";

const TimePickerInput = ({
  value = "12:00",
  amPm = "AM",
  onChangeTime,
  onChangeAmPm,
  id,
  className = "",
  disabled = false,
}) => {
  const [activeField, setActiveField] = useState(null); // 'hour' | 'minute' | null
  const containerRef = useRef(null);
  const selectedItemRef = useRef(null);
  const hourInputRef = useRef(null);
  const minuteInputRef = useRef(null);

  // Parse hours and minutes from value (expected format "HH:MM")
  const parseTime = (val) => {
    if (!val || typeof val !== "string" || !val.includes(":")) {
      return { hour: "12", minute: "00" };
    }
    const [h, m] = val.split(":");
    return { hour: h !== undefined ? h : "", minute: m !== undefined ? m : "" };
  };

  const { hour, minute } = parseTime(value);

  // Options lists
  const hoursList = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
  const minutesList = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

  const [dropUp, setDropUp] = useState(false);

  const updateTimeRaw = (hStr, mStr) => {
    if (onChangeTime) {
      onChangeTime(`${hStr}:${mStr}`);
    }
  };

  const updateTimeFormatted = (hStr, mStr) => {
    let hNum = parseInt(hStr, 10);
    let mNum = parseInt(mStr, 10);

    let finalH = isNaN(hNum) ? "12" : String(hNum).padStart(2, "0");
    if (hNum > 12) finalH = "12";
    if (hNum === 0) finalH = "12";

    let finalM = isNaN(mNum) ? "00" : String(mNum).padStart(2, "0");
    if (mNum > 59) finalM = "59";

    if (onChangeTime) {
      onChangeTime(`${finalH}:${finalM}`);
    }
  };

  // Handle outside click to close dropdown & finalize values
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        updateTimeFormatted(hour, minute);
        setActiveField(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [hour, minute]);

  // Auto-detect whether to position dropdown upwards if near bottom of screen
  useEffect(() => {
    if (activeField && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 210 && rect.top > spaceBelow) {
        setDropUp(true);
      } else {
        setDropUp(false);
      }
    }
  }, [activeField]);

  // Auto-scroll selected item into view when activeField changes
  useEffect(() => {
    if (activeField && selectedItemRef.current) {
      selectedItemRef.current.scrollIntoView({ block: "center", behavior: "auto" });
    }
  }, [activeField, hour, minute]);

  const handleHourSelect = (h) => {
    updateTimeFormatted(h, minute);
    setActiveField("minute"); // Auto switch to minute picker after selecting hour
  };

  const handleMinuteSelect = (m) => {
    updateTimeFormatted(hour, m);
    setActiveField(null); // Close picker after selecting minute
  };

  const handleHourInputChange = (e) => {
    let raw = e.target.value.replace(/\D/g, "");
    if (raw === "") {
      updateTimeRaw("", minute);
      return;
    }
    if (raw.length > 2) raw = raw.slice(-2);
    let num = parseInt(raw, 10);
    if (num > 12) raw = "12";
    updateTimeRaw(raw, minute);
  };

  const handleMinuteInputChange = (e) => {
    let raw = e.target.value.replace(/\D/g, "");
    if (raw === "") {
      updateTimeRaw(hour, "");
      return;
    }
    if (raw.length > 2) raw = raw.slice(-2);
    let num = parseInt(raw, 10);
    if (num > 59) raw = "59";
    updateTimeRaw(hour, raw);
  };

  const handleHourBlur = () => {
    updateTimeFormatted(hour, minute);
  };

  const handleMinuteBlur = () => {
    updateTimeFormatted(hour, minute);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      updateTimeFormatted(hour, minute);
      setActiveField(null);
    } else if (e.key === "Tab") {
      updateTimeFormatted(hour, minute);
      if (activeField === "hour") {
        setActiveField("minute");
      } else {
        setActiveField(null);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      let curH = parseInt(hour, 10);
      let curM = parseInt(minute, 10);
      if (isNaN(curH)) curH = 12;
      if (isNaN(curM)) curM = 0;
      if (activeField === "hour") {
        let prevH = curH - 1;
        if (prevH < 1) prevH = 12;
        updateTimeFormatted(prevH, minute);
      } else if (activeField === "minute") {
        let prevM = curM - 1;
        if (prevM < 0) prevM = 59;
        updateTimeFormatted(hour, prevM);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      let curH = parseInt(hour, 10);
      let curM = parseInt(minute, 10);
      if (isNaN(curH)) curH = 12;
      if (isNaN(curM)) curM = 0;
      if (activeField === "hour") {
        let nextH = curH + 1;
        if (nextH > 12) nextH = 1;
        updateTimeFormatted(nextH, minute);
      } else if (activeField === "minute") {
        let nextM = curM + 1;
        if (nextM > 59) nextM = 0;
        updateTimeFormatted(hour, nextM);
      }
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-flex items-center gap-2 ${className}`}>
      {/* Time Display & Selector Input Box */}
      <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 h-11 shadow-sm focus-within:ring-2 focus-within:ring-primary/40 focus-within:border-primary transition-all">
        {/* Clock Icon */}
        <Icon name="schedule" size={18} className="text-slate-400 mr-2 flex-shrink-0" />

        {/* Hour Input / Display Box */}
        <div className="relative">
          <input
            ref={hourInputRef}
            id={id ? `${id}-hour` : undefined}
            type="text"
            disabled={disabled}
            value={hour}
            onFocus={() => setActiveField("hour")}
            onClick={() => setActiveField("hour")}
            onChange={handleHourInputChange}
            onBlur={handleHourBlur}
            onKeyDown={handleKeyDown}
            placeholder="12"
            className={`w-8 h-7 text-center font-bold text-sm rounded transition-colors focus:outline-none cursor-pointer ${
              activeField === "hour"
                ? "bg-primary/15 text-primary border border-primary/30"
                : "text-slate-800 hover:bg-slate-200/60"
            }`}
          />
        </div>

        {/* Separator */}
        <span className="font-bold text-slate-400 mx-1 select-none">:</span>

        {/* Minute Input / Display Box */}
        <div className="relative">
          <input
            ref={minuteInputRef}
            id={id ? `${id}-minute` : undefined}
            type="text"
            disabled={disabled}
            value={minute}
            onFocus={() => setActiveField("minute")}
            onClick={() => setActiveField("minute")}
            onChange={handleMinuteInputChange}
            onBlur={handleMinuteBlur}
            onKeyDown={handleKeyDown}
            placeholder="00"
            className={`w-8 h-7 text-center font-bold text-sm rounded transition-colors focus:outline-none cursor-pointer ${
              activeField === "minute"
                ? "bg-primary/15 text-primary border border-primary/30"
                : "text-slate-800 hover:bg-slate-200/60"
            }`}
          />
        </div>
      </div>

      {/* AM / PM Toggle Selector */}
      <div className="flex bg-slate-100 border border-slate-200 rounded-xl p-1 h-11 items-center gap-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChangeAmPm && onChangeAmPm("AM")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            amPm === "AM"
              ? "bg-primary text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          AM
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChangeAmPm && onChangeAmPm("PM")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            amPm === "PM"
              ? "bg-primary text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          PM
        </button>
      </div>

      {/* Dropdown Options Menu (Matching attached screenshot) */}
      {activeField && (
        <div
          className={`absolute z-50 bg-white border border-slate-200 rounded-lg shadow-xl py-1 w-20 flex flex-col items-center animate-toast-in ${
            dropUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
          } ${
            activeField === "hour" ? "left-[36px]" : "left-[76px]"
          }`}
        >
          {/* Arrow notch */}
          <div
            className={`w-0 h-0 border-x-[6px] border-x-transparent absolute left-1/2 -translate-x-1/2 drop-shadow-sm ${
              dropUp
                ? "border-t-[6px] border-t-white -bottom-[6px]"
                : "border-b-[6px] border-b-white -top-[6px]"
            }`}
          />

          {/* Vertical scrollable options list */}
          <div className="w-full max-h-44 overflow-y-auto scrollbar-thin flex flex-col items-center py-1">
            {(activeField === "hour" ? hoursList : minutesList).map((item) => {
              const safeHour = String(parseInt(hour, 10) || 12).padStart(2, "0");
              const safeMin = String(parseInt(minute, 10) || 0).padStart(2, "0");
              const isSelected = activeField === "hour" ? item === safeHour : item === safeMin;
              return (
                <button
                  type="button"
                  key={item}
                  ref={isSelected ? selectedItemRef : null}
                  onClick={() => {
                    if (activeField === "hour") {
                      handleHourSelect(item);
                    } else {
                      handleMinuteSelect(item);
                    }
                  }}
                  className={`w-full py-1.5 text-center text-xs font-medium transition-all ${
                    isSelected
                      ? "bg-primary text-white font-bold shadow-xs"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default TimePickerInput;
