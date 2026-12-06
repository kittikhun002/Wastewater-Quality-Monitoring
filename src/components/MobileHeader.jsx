import React from 'react';
import { Menu, Droplets } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function MobileHeader() {
  const { toggleSidebar } = useApp();

  return (
    <div className="mobile-header-bar">
      <button id="menu-toggle" onClick={toggleSidebar} aria-label="Toggle Navigation">
        <Menu size={20} />
      </button>
      <span className="brand-mark" aria-hidden="true">
        <Droplets size={18} />
      </span>
      <span className="brand-name">HydroMonitor</span>
    </div>
  );
}
