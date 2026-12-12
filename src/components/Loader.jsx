import React from "react";
import Icon from './Icon';

const Loader = () => {
  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background bg-dot-grid">
      {/* Ambient background glows */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-secondary/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative flex flex-col items-center p-8 rounded-2xl glass-effect border border-outline-variant/20 shadow-xl max-w-[384px] w-full mx-4 text-center animate-scale-in">
        {/* Loading Spinner Animation */}
        <div className="relative w-20 h-20 mb-6">
          {/* Outer Ring */}
          <div className="absolute inset-0 rounded-full border-4 border-primary/10 border-t-primary animate-spin" />
          
          {/* Inner Ring (Reverse Rotation) */}
          <div className="absolute inset-2 rounded-full border-4 border-secondary/10 border-b-secondary animate-[spin_1.5s_linear_infinite_reverse]" />
          
          {/* Core Glowing Dot */}
          <div className="absolute inset-6 rounded-full bg-primary/20 flex items-center justify-center">
            <Icon name="sync" className="text-primary text-xl animate-pulse" />
          </div>
        </div>

        {/* Loading Information */}
        <h3 className="text-on-surface font-bold text-lg tracking-tight mb-1">
          Loading Portal
        </h3>
        <p className="text-xs text-on-surface-variant/80 font-medium animate-pulse">
          Setting up your workspace...
        </p>

        {/* Tiny Brand Label */}
        <div className="mt-6 pt-4 border-t border-outline-variant/10 w-full">
          <span className="text-[10px] font-bold text-on-surface-variant/40 uppercase tracking-widest block">
            Jayam Web Solution
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * Reusable Table Loader Component for all tables across the application.
 * Can be rendered directly inside a <tbody>.
 */
export const TableLoader = ({
  colSpan = 10,
  message = "Loading records...",
  subMessage = "Please wait while we fetch the latest data.",
  icon = "sync",
  className = "py-16"
}) => {
  return (
    <tr>
      <td colSpan={colSpan} className={`${className} text-center`}>
        <div className="flex flex-col items-center justify-center gap-3 animate-fade-in">
          {/* Outer Spinning Ring with Nested Reverse Ring and Glowing Icon */}
          <div className="relative flex items-center justify-center w-12 h-12">
            <div className="absolute inset-0 rounded-full border-[3px] border-primary/20 border-t-primary animate-spin" />
            <div className="absolute inset-1.5 rounded-full border-2 border-primary/10 border-b-primary/60 animate-[spin_1.5s_linear_infinite_reverse]" />
            <Icon name={icon} size={18} className="text-primary animate-pulse" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-on-surface">{message}</p>
            {subMessage && (
              <p className="text-xs text-on-surface-variant font-medium">{subMessage}</p>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
};

export default Loader;
