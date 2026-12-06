import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function ThemeToggle() {
  const { theme, toggleTheme, t } = useApp();
  const isDark = theme === 'dark';

  return (
    <button
      id="theme-toggle"
      type="button"
      className="theme-toggle-btn"
      onClick={toggleTheme}
      aria-label={t('theme.toggle')}
      title={isDark ? t('theme.light') : t('theme.dark')}
    >
      {isDark ? (
        <>
          <Sun size={15} className="theme-icon sun" />
          <span className="label-text">{t('theme.light')}</span>
        </>
      ) : (
        <>
          <Moon size={15} className="theme-icon moon" />
          <span className="label-text">{t('theme.dark')}</span>
        </>
      )}
    </button>
  );
}
