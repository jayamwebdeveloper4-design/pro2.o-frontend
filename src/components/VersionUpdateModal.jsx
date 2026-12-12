import React from 'react';
import Icon from '../components/Icon';

export default function VersionUpdateModal({ isOpen, onUpdate, buildTime }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-300">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden transform transition-all scale-100 p-6 sm:p-8 text-center relative">
        {/* Glow backdrop effect */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

        {/* Icon Container */}
        <div className="mx-auto w-20 h-20 rounded-2xl bg-gradient-to-tr from-primary/10 to-indigo-500/20 text-primary dark:text-indigo-400 flex items-center justify-center mb-6 shadow-inner ring-8 ring-primary/5">
          <Icon name="rocket" className="w-10 h-10 animate-bounce" />
        </div>

        {/* Title */}
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
          New Version Available! 🚀
        </h2>

        {/* Subtitle */}
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
          We've made improvements and fixed bugs in Jayam PM. Please refresh to load the latest update without missing out on performance improvements.
        </p>

        {buildTime && (
          <div className="inline-block bg-slate-100 dark:bg-slate-800/80 rounded-full px-3 py-1 text-xs font-mono text-slate-500 dark:text-slate-400 mb-6">
            Build: {new Date(buildTime).toLocaleDateString()} {new Date(buildTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={onUpdate}
          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-gradient-to-r from-primary to-indigo-600 text-white font-semibold text-sm rounded-xl shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/35 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
        >
          <Icon name="refresh-cw" className="w-4 h-4 animate-spin-slow" />
          Update & Refresh Now
        </button>
      </div>
    </div>
  );
}
