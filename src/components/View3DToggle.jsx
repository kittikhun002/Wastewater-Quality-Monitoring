import React from 'react';
import { Box } from 'lucide-react';
import { useApp } from '../context/AppContext';

// ปุ่มสลับระหว่างแดชบอร์ดกับมุมมอง 3D (อยู่ข้างปุ่มโหมดมืด/สว่าง)
export default function View3DToggle() {
  const { currentView, setCurrentView, t } = useApp();
  const active = currentView === 'pond3d';

  return (
    <button
      id="view3d-toggle"
      type="button"
      className={`theme-toggle-btn view3d-btn${active ? ' active' : ''}`}
      onClick={() => setCurrentView(active ? 'dashboard' : 'pond3d')}
      aria-pressed={active}
      title={t('p3d.buttonTitle')}
    >
      <Box size={15} />
      <span className="label-text">{t('p3d.button')}</span>
    </button>
  );
}
