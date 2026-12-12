import React, { useRef } from "react";
import Icon from "./Icon";

// Helper: convert YYYY-MM-DD -> DD/MM/YYYY
const formatToDDMMYYYY = (isoStr) => {
  if (!isoStr) return "";
  const dateOnly = String(isoStr).split("T")[0];
  const parts = dateOnly.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    const [y, m, d] = parts;
    return `${d}/${m}/${y}`;
  }
  return isoStr;
};

const FormattedDateInput = ({
  value = "",
  onChange,
  className = "",
  placeholder = "DD/MM/YYYY",
  allowClear = false,
  max,
  min,
  disabled = false,
  required = false,
  id,
  name,
}) => {
  const datePickerRef = useRef(null);

  const handleNativeChange = (e) => {
    if (onChange) {
      onChange(e.target.value); // Returns YYYY-MM-DD string
    }
  };

  const handleOpenPicker = () => {
    if (disabled) return;
    if (datePickerRef.current) {
      try {
        if (typeof datePickerRef.current.showPicker === "function") {
          datePickerRef.current.showPicker();
        } else {
          datePickerRef.current.focus();
          datePickerRef.current.click();
        }
      } catch (err) {
        console.error("showPicker error:", err);
      }
    }
  };

  const handleClear = (e) => {
    e.stopPropagation();
    if (disabled) return;
    if (onChange) {
      onChange("");
    }
  };

  const hasHeightClass = className && /\bh-\d+/.test(className);
  const containerClasses = `relative flex items-center w-full min-w-0 ${!hasHeightClass ? "h-11" : ""} ${className}`.trim();

  return (
    <div className={containerClasses}>
      {/* Display Input Field (Always shows DD/MM/YYYY) */}
      <input
        id={id}
        name={name}
        type="text"
        readOnly
        disabled={disabled}
        required={required}
        value={formatToDDMMYYYY(value)}
        placeholder={placeholder}
        onClick={handleOpenPicker}
        className="w-full h-full px-3.5 pr-10 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold text-sm cursor-pointer hover:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all disabled:opacity-50 disabled:cursor-not-allowed select-none shadow-xs"
      />

      {/* Hidden Native Date Input for Picker Trigger */}
      <input
        ref={datePickerRef}
        type="date"
        value={value ? String(value).split("T")[0] : ""}
        onChange={handleNativeChange}
        max={max}
        min={min}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          opacity: 0,
          pointerEvents: "none",
          zIndex: -1,
        }}
      />

      {/* Icons */}
      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-auto">
        {allowClear && value && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="p-1 hover:bg-surface-container text-error rounded-full transition-colors cursor-pointer"
            title="Clear date"
          >
            <Icon name="close" size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={handleOpenPicker}
          disabled={disabled}
          className="p-1 text-on-surface-variant hover:text-primary transition-colors cursor-pointer flex items-center justify-center rounded-md"
          title="Choose date"
        >
          <Icon name="calendar_today" size={18} />
        </button>
      </div>
    </div>
  );
};

export default FormattedDateInput;
