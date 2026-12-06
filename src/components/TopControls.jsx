import React from 'react';
import ThemeToggle from './ThemeToggle';
import LanguageToggle from './LanguageToggle';

export default function TopControls({ floating = false }) {
  return (
    <div className={`top-bar-controls${floating ? ' floating' : ''}`} aria-label="System controls">
      <ThemeToggle />
      <LanguageToggle />
    </div>
  );
}
