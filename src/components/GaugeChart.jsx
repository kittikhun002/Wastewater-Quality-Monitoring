import React, { useEffect, useRef } from 'react';
import { Pencil } from 'lucide-react';
import { ChartJS, ensureChartRegistered } from '../utils/chartSetup';
import { getGaugeSeverity } from '../utils/thresholds';
import { useApp } from '../context/AppContext';

ensureChartRegistered();

function GaugeChart({
  value,
  max = 14,
  unit = '',
  title = '',
  color = '#22c55e',
  alertLow = null,
  alertHigh = null,
  warnColor = '#facc15',
  alertColor = '#f87171',
  onEditRange = null,
}) {
  const { theme, t } = useApp();
  const canvasRef = useRef(null);
  const chartInstanceRef = useRef(null);

  const isEmpty =
    value === null ||
    value === undefined ||
    value === '' ||
    value === '-' ||
    (typeof value === 'string' && value.trim() === '');
  const numVal = isEmpty ? NaN : Number(value);
  const isValid = Number.isFinite(numVal);
  const displayVal = isValid ? numVal.toFixed(2) : '-';

  const severity = getGaugeSeverity(value, { alertLow, alertHigh, scaleMax: max });
  const isWarn = severity === 'warn';
  const isCritical = severity === 'critical';
  const isAbnormal = isWarn || isCritical;

  const activeColor = isCritical ? alertColor : isWarn ? warnColor : color;
  const badgeClass = isCritical ? 'alert' : isWarn ? 'warn' : 'ok';
  const isLight = theme === 'light';
  const trackColor = isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(148, 163, 184, 0.12)';

  let rangeText = null;
  if (alertLow !== null && alertHigh !== null) rangeText = `${alertLow} – ${alertHigh}`;
  else if (alertLow !== null) rangeText = `≥ ${alertLow}`;
  else if (alertHigh !== null) rangeText = `≤ ${alertHigh}`;

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');

    const chartValue = isValid ? Math.max(0, Math.min(numVal, max)) : 0;
    const remaining = max - chartValue;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.data.datasets[0].data = [chartValue, remaining];
      chartInstanceRef.current.data.datasets[0].backgroundColor = [activeColor, trackColor];
      chartInstanceRef.current.update('none');
      return;
    }

    chartInstanceRef.current = new ChartJS(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Value', 'Remaining'],
        datasets: [
          {
            data: [chartValue, remaining],
            backgroundColor: [activeColor, trackColor],
            borderWidth: 0,
            borderRadius: 12,
            cutout: '82%',
          },
        ],
      },
      options: {
        rotation: -90,
        circumference: 180,
        aspectRatio: 2,
        layout: { padding: 0 },
        animation: {
          animateRotate: true,
          animateScale: false,
          duration: 280,
        },
        plugins: {
          tooltip: { enabled: false },
          legend: { display: false },
        },
        maintainAspectRatio: false,
        responsive: true,
      },
    });
  }, [value, max, activeColor, isValid, trackColor]);

  useEffect(() => () => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }
  }, []);

  return (
    <div className="glass-card gauge-card">
      <div className="card-head">
        {title && <h3>{title}</h3>}
        {isValid && (alertLow !== null || alertHigh !== null) && (
          <span className={`gauge-state ${badgeClass}`}>
            {isAbnormal ? t('gauge.alert') : t('gauge.normal')}
          </span>
        )}
      </div>

      <div className="gauge-wrap">
        <canvas ref={canvasRef} />
        <div className="gauge-readout">
          <span className="gauge-value" style={{ color: isAbnormal ? activeColor : 'var(--text-heading)' }}>
            {displayVal}
          </span>
          {unit && <span className="gauge-unit">{unit}</span>}
        </div>
      </div>
      <div className="gauge-scale">
        <span>0</span>
        <span>{max}</span>
      </div>

      {rangeText && (
        <div className="gauge-range">
          <span>{t('gauge.range')}</span>
          {onEditRange ? (
            <button
              type="button"
              className="gauge-range-edit"
              onClick={onEditRange}
              title={t('thresholds.editBtn')}
            >
              <strong>{rangeText} {unit}</strong>
              <Pencil size={12} />
            </button>
          ) : (
            <strong>{rangeText} {unit}</strong>
          )}
        </div>
      )}
    </div>
  );
}

export default React.memo(GaugeChart);
