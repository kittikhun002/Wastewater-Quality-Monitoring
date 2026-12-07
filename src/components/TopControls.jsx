import React from 'react';
import ThemeToggle from './ThemeToggle';
import LanguageToggle from './LanguageToggle';
import View3DToggle from './View3DToggle';

export default function TopControls({ floating = false }) {
  return (
    <div className={`top-bar-controls${floating ? ' floating' : ''}`} aria-label="System controls">
      {!floating && <View3DToggle />}
      <ThemeToggle />
      <LanguageToggle />
    </div>
  );
}
