import React from 'react';
import { useApp } from '../context/AppContext';

export default function LanguageToggle() {
  const { language, toggleLanguage } = useApp();

  return (
    <button
      id="lang-toggle"
      className="lang-toggle"
      onClick={toggleLanguage}
      aria-label="Toggle Language"
    >
      {language === 'th' ? 'EN' : 'TH'}
    </button>
  );
}
