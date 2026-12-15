import React from 'react';
import { Layers } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function TreatmentUnitBar({ compact = false }) {
  const { t, treatmentUnits, activeUnit, setActiveUnitId, unitSummaries } = useApp();

  // Keep UI clean & unchanged when only 1 treatment unit exists
  if (!Array.isArray(treatmentUnits) || treatmentUnits.length < 2) {
    return null;
  }

  const summaryById = new Map((unitSummaries || []).map((s) => [String(s.unitId), s]));

  return (
    <div className={`unit-switcher-bar${compact ? ' compact' : ''}`} role="tablist" aria-label={t('units.switcherLabel')}>
      <span className="unit-switcher-label">
        <Layers size={14} />
        <span>{t('units.switcherLabel')}:</span>
      </span>
      <div className="unit-switcher-pills">
        {treatmentUnits.map((unit) => {
          const isSelected = activeUnit && String(activeUnit.id) === String(unit.id);
          const summary = summaryById.get(String(unit.id));
          const st = summary?.status || 'nodata';
          return (
            <button
              key={unit.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`unit-pill${isSelected ? ' active' : ''}`}
              onClick={() => setActiveUnitId(unit.id)}
              title={unit.locationNote || unit.name}
            >
              <span className={`unit-status-dot status-${st}`} aria-hidden="true" />
              <span className="unit-pill-name">{unit.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
