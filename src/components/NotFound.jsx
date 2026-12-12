import Icon from './Icon';
import React from "react";

import { useNavigate } from "react-router-dom";


const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background bg-dot-grid p-6 relative overflow-hidden">
      {/* Ambient background glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-secondary/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-[448px] w-full text-center z-10 animate-scale-in">
        {/* Sleek SVG Illustration */}
        <div className="flex justify-center mb-6 select-none">
          <div className="relative w-48 h-48 bg-surface-container-lowest login-card border border-outline-variant/30 rounded-2xl flex items-center justify-center shadow-lg group">
            {/* Pulsing Grid Radar lines */}
            <div className="absolute inset-4 rounded-full border border-dashed border-outline-variant/20 animate-[spin_20s_linear_infinite]" />
            <div className="absolute inset-10 rounded-full border border-dashed border-primary/20 animate-[spin_10s_linear_infinite_reverse]" />

            {/* Main Central Icon */}
            <Icon name="map_fail" size={72} className="text-primary/80 group-hover:scale-110 transition-transform duration-300" />

            {/* Float badges */}
            <Icon name="extension" size={24} className="absolute top-4 right-4 text-secondary/35  animate-bounce" />
            <Icon name="error" size={22} className="absolute bottom-5 left-5 text-error/35  animate-pulse" />
          </div>
        </div>

        {/* 404 Text */}
        <h1 className="text-display-lg font-display-lg bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent select-none">
          404
        </h1>
        <h2 className="text-[#2c364a] font-bold text-[22px] tracking-tight mt-2">
          Page Not Found
        </h2>
        <p className="text-on-surface-variant/80 text-sm mt-3 leading-relaxed max-w-[384px] mx-auto">
          The link you followed might be broken, or the page may have been removed or renamed.
        </p>

        {/* Quick Nav Options */}
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center items-stretch sm:items-center">
          <button
            onClick={() => navigate(-1)}
            className="h-11 inline-flex items-center justify-center gap-1.5 px-6 border border-outline-variant/30 bg-white text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-sm transition-all cursor-pointer shadow-sm"
          >
            <Icon name="arrow_back" size={18} />
            Go Back
          </button>

          <button
            onClick={() => {
              if (window.location.pathname.includes("/admin")) {
                navigate("/admin/dashboard");
              } else {
                navigate("/employees/dashboard");
              }
            }}
            className="h-11 inline-flex items-center justify-center gap-1.5 px-6 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10"
          >
            <Icon name="home" size={18} />
            Dashboard
          </button>
        </div>

        {/* Brand Footer */}
        <footer className="mt-12 text-xs text-[#545f73]/80 select-none">
          © {new Date().getFullYear()} Crafted with{" "}
          <span className="text-primary">❤️</span> by Jayam Web Solutions
        </footer>
      </div>
    </div>
  );
};

export default NotFound;
