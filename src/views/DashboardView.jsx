import React, { useMemo } from 'react';
import {
  Activity,
  FlaskConical,
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCw,
  Clock,
  WifiOff,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import GaugeChart from '../components/GaugeChart';
import TreatmentUnitBar from '../components/TreatmentUnitBar';
import {
  getLatestDashboardSnapshot,
  formatHistoryTimestamp,
  formatRelativeTime,
} from '../utils/calculations';
import { getGaugeSeverity } from '../utils/thresholds';
import config from '../config';

function ParamBox({ label, value, unit, id, icon: Icon }) {
  return (
    <div className="param-box">
      <span className="label">
        {Icon && <Icon size={13} />}
        {label}
      </span>
      <span className="reading">
        <span className="val" id={id}>{value}</span>
        <span className="unit">{unit}</span>
      </span>
    </div>
  );
}

const ParamsCard = React.memo(function ParamsCard({ title, values, suffix = '' }) {
  return (
    <div className="glass-card params-card">
      <div className="card-head">
        <h3>
          <Activity size={16} />
          {title}
        </h3>
      </div>
      <div className="params-grid">
        <ParamBox label="SS/TSS" value={values.ss} unit="mg/L" id={`val-ss${suffix}`} icon={FlaskConical} />
        <ParamBox label="Nitrite" value={values.nitrite} unit="mg/L" id={`val-nitrite${suffix}`} icon={FlaskConical} />
        <ParamBox label="Nitrate" value={values.nitrate} unit="mg/L" id={`val-nitrate${suffix}`} icon={FlaskConical} />
        <ParamBox label="Phosphate" value={values.phosphate} unit="mg/L" id={`val-phosphate${suffix}`} icon={FlaskConical} />
        <ParamBox label="Water In" value={values.levelIn} unit="cm" id={`val-level-in${suffix}`} icon={ArrowDownToLine} />
        <ParamBox label="Water Out" value={values.levelOut} unit="cm" id={`val-level-out${suffix}`} icon={ArrowUpFromLine} />
      </div>
    </div>
  );
});

export default function DashboardView() {
  const {
    t,
    unitHistoryData: historyData,
    theme,
    supabaseError,
    language,
    unitDevices: devices,
    isRefreshing,
    refreshLiveData,
    isAdmin,
    mfaEnabled,
    mfaBannerDismissed,
    dismissMfaBanner,
    setIsMfaModalOpen,
    displayThresholds,
    openThresholdsModal,
  } = useApp();

  // Extract all latest values for both "หลังบำบัด" & "ก่อนบำบัด" (excluding test stations)
  const { after, before, latestTimestamp } = useMemo(
    () => getLatestDashboardSnapshot(historyData, { excludeTestStations: true }),
    [historyData]
  );
  const afterPh = after.ph;
  const afterDo = after.do;
  const beforePh = before.ph;
  const beforeDo = before.do;

  // Detect offline or delayed production sensors (ignoring test stations)
  const offlineStations = useMemo(() => {
    if (config.isMockEnabled || !Array.isArray(devices)) return [];
    return devices.filter((d) => d.fromSupabase && !d.isTest && d.status !== 'active');
  }, [devices]);

  // System status calculation based on after treatment
  const statusInfo = useMemo(() => {
    const isLight = theme === 'light';
    if (afterPh === null && afterDo === null) {
      return {
        label: t('status.noData'),
        color: isLight ? '#64748b' : '#94a3b8',
        bg: isLight ? 'rgba(100, 116, 139, 0.10)' : 'rgba(148, 163, 184, 0.12)',
        border: isLight ? 'rgba(100, 116, 139, 0.28)' : 'rgba(148, 163, 184, 0.28)',
      };
    }
    const phSeverity = getGaugeSeverity(afterPh, {
      alertLow: displayThresholds.afterPhMin,
      alertHigh: displayThresholds.afterPhMax,
      scaleMax: 14,
    });
    const doSeverity = getGaugeSeverity(afterDo, {
      alertLow: displayThresholds.afterDoMin,
      alertHigh: displayThresholds.afterDoMax,
      scaleMax: 15,
    });

    if (phSeverity === 'critical' || doSeverity === 'critical') {
      return {
        label: t('status.critical'),
        color: isLight ? '#dc2626' : '#f87171',
        bg: isLight ? 'rgba(239, 68, 68, 0.10)' : 'rgba(248, 113, 113, 0.12)',
        border: isLight ? 'rgba(239, 68, 68, 0.28)' : 'rgba(248, 113, 113, 0.32)',
      };
    }
    if (phSeverity === 'warn' || doSeverity === 'warn') {
      return {
        label: t('status.warning'),
        color: isLight ? '#b45309' : '#facc15',
        bg: isLight ? 'rgba(217, 119, 6, 0.10)' : 'rgba(250, 204, 21, 0.12)',
        border: isLight ? 'rgba(217, 119, 6, 0.28)' : 'rgba(250, 204, 21, 0.32)',
      };
    }
    return {
      label: t('status.online'),
      color: isLight ? '#16a34a' : '#4ade80',
      bg: isLight ? 'rgba(22, 163, 74, 0.10)' : 'rgba(74, 222, 128, 0.12)',
      border: isLight ? 'rgba(22, 163, 74, 0.28)' : 'rgba(74, 222, 128, 0.28)',
    };
  }, [afterPh, afterDo, displayThresholds, t, theme]);

  const isLight = theme === 'light';
  const okColor = isLight ? '#16a34a' : '#22c55e';
  const warnColor = isLight ? '#d97706' : '#facc15';
  const dangerColor = isLight ? '#dc2626' : '#f87171';

  return (
    <div id="dashboard-view" className="page-section active">
      <div className="page-header">
        <div>
          <h1>{t('dashboard.title')}</h1>
          <p>{t('dashboard.subtitle')}</p>
          {latestTimestamp && (
            <div className="freshness-meta">
              <Clock size={13} />
              <span>
                {t('dashboard.lastUpdated')}: <strong>{formatHistoryTimestamp(latestTimestamp, language)}</strong>{' '}
                ({formatRelativeTime(latestTimestamp, language)})
              </span>
            </div>
          )}
        </div>

        <div className="actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => openThresholdsModal(null)}
            title={t('thresholds.editBtn')}
          >
            <SlidersHorizontal size={15} />
            <span>{t('thresholds.editBtn')}</span>
          </button>
          {!config.isMockEnabled && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => refreshLiveData()}
              disabled={isRefreshing}
              title={t('common.refresh')}
            >
              <RefreshCw size={15} className={isRefreshing ? 'spin-icon' : ''} />
              <span>{t('common.refresh')}</span>
            </button>
          )}

          <div
            className="status-badge"
            id="system-status-badge"
            style={{
              borderColor: statusInfo.border,
              background: statusInfo.bg,
              color: statusInfo.color,
            }}
          >
            <span
              className="dot"
              id="system-status-dot"
              style={{ color: statusInfo.color, boxShadow: `0 0 10px ${statusInfo.color}` }}
            />
            <span id="system-status-text">{statusInfo.label}</span>
          </div>
        </div>
      </div>

      <TreatmentUnitBar />

      {supabaseError && (
        <div
          className="glass-card"
          role="alert"
          style={{
            marginBottom: 20,
            borderColor: 'rgba(245, 158, 11, 0.4)',
            background: isLight ? 'rgba(245, 158, 11, 0.08)' : 'rgba(251, 191, 36, 0.08)',
            padding: '14px 18px',
            fontSize: 13,
            lineHeight: 1.6,
          }}
        >
          <strong style={{ color: isLight ? '#b45309' : '#fbbf24' }}>
            {language === 'th'
              ? 'เชื่อมต่อ Supabase สำเร็จ แต่ยังไม่มีสิทธิ์อ่านตาราง'
              : 'Connected to Supabase, but table read permission is missing'}
          </strong>
          <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>
            {supabaseError.code === '42501'
              ? (language === 'th'
                  ? 'กรุณาให้เจ้าของ Supabase รันไฟล์ supabase_auth_setup.sql เพื่อเปิดสิทธิ์อ่านตาราง hospital, station และ measurement_data ให้ role authenticated'
                  : 'Please ask the Supabase owner to run supabase_auth_setup.sql to grant SELECT on hospital, station, and measurement_data to role authenticated.')
              : supabaseError.message}
          </div>
        </div>
      )}

      {/* Admin 2FA Recommendation Banner (Option A: dismissible prompt for admins without 2FA) */}
      {!config.isMockEnabled && isAdmin && !mfaEnabled && !mfaBannerDismissed && (
        <div className="mfa-recommend-banner" role="status">
          <div className="mfa-recommend-left">
            <ShieldCheck size={18} style={{ flexShrink: 0, color: 'var(--primary)' }} />
            <div>
              <strong>{t('mfa.adminBannerTitle')}</strong>
              <p>{t('mfa.adminBannerDesc')}</p>
            </div>
          </div>
          <div className="mfa-recommend-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setIsMfaModalOpen(true)}
            >
              {t('mfa.setupNow')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={dismissMfaBanner}
            >
              {t('mfa.later')}
            </button>
          </div>
        </div>
      )}

      {/* Offline / Delayed Sensor Warning Banner */}
      {offlineStations.length > 0 && (
        <div className="offline-banner" role="alert">
          <WifiOff size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>{t('dashboard.sensorOfflineTitle')}</strong>
            <div className="offline-banner-sub">
              {offlineStations.map((s) => (
                <span key={s.id} className="offline-station-pill">
                  {s.name}:{' '}
                  {s.lastSeen
                    ? `${formatHistoryTimestamp(s.lastSeen, language)} (${formatRelativeTime(s.lastSeen, language)})`
                    : t('devices.neverSeen')}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 1: หลังบำบัด (After Treatment) */}
      <div className="dashboard-section">
        <h2 className="dashboard-section-title">
          <span className="section-tag after">{t('section.set1')}</span>
          <span className="section-hint">{t('section.hintAfter')}</span>
          {after.latestTimestamp && (
            <span className="section-updated">
              <Clock size={11} /> {formatRelativeTime(after.latestTimestamp, language)}
            </span>
          )}
          <span className="section-rule" />
        </h2>
        <div className="dashboard-grid">
          <GaugeChart
            title="pH Level"
            value={afterPh}
            max={14}
            unit="pH"
            color={okColor}
            warnColor={warnColor}
            alertLow={displayThresholds.afterPhMin}
            alertHigh={displayThresholds.afterPhMax}
            alertColor={dangerColor}
            onEditRange={() => openThresholdsModal('after')}
          />

          <GaugeChart
            title="Dissolved Oxygen"
            value={afterDo}
            max={15}
            unit="mg/L"
            color={okColor}
            warnColor={warnColor}
            alertLow={displayThresholds.afterDoMin}
            alertHigh={displayThresholds.afterDoMax}
            alertColor={dangerColor}
            onEditRange={() => openThresholdsModal('after')}
          />

          <ParamsCard
            title={t('dashboard.otherParams')}
            values={after}
          />
        </div>
      </div>

      {/* SECTION 2: ก่อนบำบัด (Before Treatment) */}
      <div className="dashboard-section">
        <h2 className="dashboard-section-title">
          <span className="section-tag before">{t('section.set2')}</span>
          <span className="section-hint">{t('section.hintBefore')}</span>
          {before.latestTimestamp && (
            <span className="section-updated">
              <Clock size={11} /> {formatRelativeTime(before.latestTimestamp, language)}
            </span>
          )}
          <span className="section-rule" />
        </h2>
        <div className="dashboard-grid">
          <GaugeChart
            title="pH Level"
            value={beforePh}
            max={14}
            unit="pH"
            color={okColor}
            warnColor={warnColor}
            alertLow={displayThresholds.beforePhMin}
            alertHigh={displayThresholds.beforePhMax}
            alertColor={dangerColor}
            onEditRange={() => openThresholdsModal('before')}
          />

          <GaugeChart
            title="Dissolved Oxygen"
            value={beforeDo}
            max={15}
            unit="mg/L"
            color={okColor}
            warnColor={warnColor}
            alertLow={displayThresholds.beforeDoMin}
            alertHigh={displayThresholds.beforeDoMax}
            alertColor={dangerColor}
            onEditRange={() => openThresholdsModal('before')}
          />

          <ParamsCard
            title={t('dashboard.otherParams')}
            suffix="-post"
            values={before}
          />
        </div>
      </div>
    </div>
  );
}
