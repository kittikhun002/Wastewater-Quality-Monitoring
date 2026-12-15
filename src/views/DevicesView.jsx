import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  Cpu,
  Clock,
  Building2,
  Hash,
  ShieldCheck,
  Layers,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import DeviceModal from '../components/DeviceModal';
import TreatmentUnitModal from '../components/TreatmentUnitModal';
import { formatHistoryTimestamp, formatRelativeTime } from '../utils/calculations';
import config from '../config';

export default function DevicesView() {
  const {
    t,
    language,
    isAdmin,
    devices,
    deleteDevice,
    refreshLiveData,
    isRefreshing,
    treatmentUnits,
    treatmentUnitsDbMissing,
    unitSummaries,
    deleteTreatmentUnit,
    setActiveUnitId,
    setCurrentView,
  } = useApp();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState(null);
  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);

  const isLiveMode = !config.isMockEnabled;

  const summaryByUnitId = useMemo(
    () => new Map((unitSummaries || []).map((s) => [String(s.unitId), s])),
    [unitSummaries]
  );

  // Map stationId -> treatment unit name for quick pairing visibility on each sensor card
  const pairedUnitByStationId = useMemo(() => {
    const map = new Map();
    for (const u of treatmentUnits || []) {
      if (u.preStationId) map.set(Number(u.preStationId), u.name);
      if (u.postStationId) map.set(Number(u.postStationId), u.name);
    }
    return map;
  }, [treatmentUnits]);

  const handleOpenAddUnit = () => {
    setEditingUnit(null);
    setIsUnitModalOpen(true);
  };

  const handleOpenEditUnit = (unit) => {
    setEditingUnit(unit);
    setIsUnitModalOpen(true);
  };

  const handleDeleteUnit = async (unit) => {
    if (unit.isVirtual) return;
    const msg = t('units.deleteConfirm').replace('{name}', unit.name || '');
    if (!window.confirm(msg)) return;
    const res = await deleteTreatmentUnit(unit.id);
    if (!res?.ok) {
      alert(res?.error === 'permission_denied' ? t('units.errPermissionDenied') : t('alert.deleteFailed'));
    }
  };

  const handleOpenUnitDashboard = (unit) => {
    setActiveUnitId(unit.id);
    setCurrentView('dashboard');
  };

  const handleOpenAdd = () => {
    setEditingDevice(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (dev) => {
    setEditingDevice(dev);
    setIsModalOpen(true);
  };

  const handleDelete = async (dev) => {
    const confirmMsg = isLiveMode
      ? t('devices.deleteStationConfirm').replace('{name}', dev.name || dev.deviceCode || '')
      : t('devices.deleteConfirm');

    if (window.confirm(confirmMsg)) {
      const result = await deleteDevice(dev.id);
      if (!result?.ok) {
        if (result?.error === 'station_in_use') {
          alert(t('alert.stationInUse'));
        } else if (result?.error === 'permission_denied') {
          alert(t('alert.stationDeleteDenied'));
        } else {
          alert(t('alert.deleteFailed'));
        }
      }
    }
  };

  const getStatusLabel = (status) => {
    if (status === 'active') return isLiveMode ? t('devices.statusOnline') : t('devices.statusActive');
    if (status === 'maintenance') return isLiveMode ? t('devices.statusDelayed') : t('devices.statusMaintenance');
    if (status === 'offline') return t('devices.statusOffline');
    return status || '-';
  };

  return (
    <div id="devices-view" className="page-section active">
      <div className="page-header">
        <div>
          <h1>{isLiveMode ? t('devices.stationTitle') : t('devices.title')}</h1>
          {isLiveMode && <p>{t('devices.stationSubtitle')}</p>}
        </div>

        <div className="actions">
          {isLiveMode ? (
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => refreshLiveData()}
                disabled={isRefreshing}
              >
                <RefreshCw size={16} className={isRefreshing ? 'spin-icon' : ''} />
                <span>{t('common.refresh')}</span>
              </button>
              {isAdmin && (
                <button type="button" className="btn btn-primary" onClick={handleOpenAdd}>
                  <Plus size={18} /> <span>{t('devices.addStation')}</span>
                </button>
              )}
            </>
          ) : (
            <button className="btn btn-primary" onClick={handleOpenAdd}>
              <Plus size={18} /> <span>{t('devices.add')}</span>
            </button>
          )}
        </div>
      </div>

      {isLiveMode && (
        <div className="readonly-banner">
          <ShieldCheck size={16} style={{ flexShrink: 0 }} />
          <span>{t('devices.stationEditNotice')}</span>
        </div>
      )}

      {/* SECTION 1: Treatment Units (Pre <-> Post Pairing) */}
      <div className="units-section">
        <div className="units-section-head">
          <div>
            <h2>
              <Layers size={18} />
              <span>{t('units.sectionTitle')}</span>
              <span className="units-count-pill">{treatmentUnits.length}</span>
            </h2>
            <p>{t('units.sectionSubtitle')}</p>
          </div>
          {isAdmin && (
            <button type="button" className="btn btn-primary" onClick={handleOpenAddUnit}>
              <Plus size={17} />
              <span>{t('units.addUnit')}</span>
            </button>
          )}
        </div>

        {isLiveMode && treatmentUnitsDbMissing && (
          <div className="auth-alert error" style={{ marginBottom: 14 }}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{t('units.errDbNotMigrated')}</span>
          </div>
        )}

        <div className="unit-grid">
          {treatmentUnits.map((unit) => {
            const summary = summaryByUnitId.get(String(unit.id));
            const status = summary?.status || 'nodata';
            const statusLabel =
              status === 'alert'
                ? t('status.critical')
                : status === 'offline'
                  ? t('devices.statusOffline')
                  : status === 'normal'
                    ? t('status.online')
                    : t('status.noData');

            return (
              <div className="glass-card unit-card" key={unit.id}>
                <div className="unit-card-head">
                  <div>
                    <h3>{unit.name}</h3>
                    {unit.locationNote && <p className="unit-card-loc">{unit.locationNote}</p>}
                  </div>
                  <span className={`unit-card-status status-${status}`}>
                    <span className={`unit-status-dot status-${status}`} />
                    {statusLabel}
                  </span>
                </div>

                <div className="unit-pair-list">
                  <div className="unit-pair-row">
                    <span className="station-type-tag before">{t('section.set2')}</span>
                    {summary?.preDevice ? (
                      <div className="unit-pair-device">
                        <strong>{summary.preDevice.name}</strong>
                        <small>{summary.preDevice.deviceCode}</small>
                      </div>
                    ) : (
                      <span className="unit-pair-empty">{t('units.unassignedShort')}</span>
                    )}
                  </div>
                  <div className="unit-pair-row">
                    <span className="station-type-tag after">{t('section.set1')}</span>
                    {summary?.postDevice ? (
                      <div className="unit-pair-device">
                        <strong>{summary.postDevice.name}</strong>
                        <small>{summary.postDevice.deviceCode}</small>
                      </div>
                    ) : (
                      <span className="unit-pair-empty">{t('units.unassignedShort')}</span>
                    )}
                  </div>
                </div>

                <div className="unit-card-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1 }}
                    onClick={() => handleOpenUnitDashboard(unit)}
                  >
                    <ExternalLink size={14} />
                    <span>{t('units.openDashboard')}</span>
                  </button>
                  {isAdmin && !unit.isVirtual && (
                    <>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => handleOpenEditUnit(unit)}
                        title={t('units.editUnit')}
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}
                        onClick={() => handleDeleteUnit(unit)}
                        title={t('common.delete')}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: Individual Sensor Stations */}
      <div className="units-section-head" style={{ marginTop: 28, marginBottom: 14 }}>
        <div>
          <h2>
            <Cpu size={18} />
            <span>{t('units.sensorsSectionTitle')}</span>
            <span className="units-count-pill">{devices.length}</span>
          </h2>
        </div>
      </div>

      <div className="device-grid" id="device-list">
        {devices.length === 0 ? (
          <div className="glass-card" style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: 40 }}>
            {t('devices.empty')}
          </div>
        ) : (
          devices.map((d) => (
            <div className="glass-card device-card" key={d.id}>
              <div className={`device-status status-${d.status || 'offline'}`}>
                {getStatusLabel(d.status)}
              </div>

              <h3>{d.name}</h3>

              {isLiveMode ? (
                <>
                  <div className="station-badges">
                    <span className={`station-type-tag ${d.mode === 'after' ? 'after' : 'before'}`}>
                      {d.mode === 'after' ? t('section.set1') : t('section.set2')}
                    </span>
                    {d.isTest && (
                      <span className="station-type-tag test">{t('history.sourceTest')}</span>
                    )}
                    {!d.isTest && d.stationId && (
                      <span className={`station-type-tag ${pairedUnitByStationId.has(Number(d.stationId)) ? 'paired' : 'unpaired'}`}>
                        {pairedUnitByStationId.has(Number(d.stationId))
                          ? `${t('units.pairedBadge')}: ${pairedUnitByStationId.get(Number(d.stationId))}`
                          : t('units.unpairedBadge')}
                      </span>
                    )}
                  </div>

                  <div className="station-meta-list">
                    <div className="station-meta-item">
                      <Building2 size={14} />
                      <span className="meta-label">{t('devices.hospital')}:</span>
                      <strong>{d.loc || '-'}</strong>
                    </div>
                    <div className="station-meta-item">
                      <Hash size={14} />
                      <span className="meta-label">{t('devices.deviceCode')}:</span>
                      <code className="meta-code">{d.deviceCode || '-'}</code>
                    </div>
                    <div className="station-meta-item">
                      <Cpu size={14} />
                      <span className="meta-label">{t('devices.firmware')}:</span>
                      <strong>{d.firmwareVersion ? `v${d.firmwareVersion}` : '-'}</strong>
                    </div>
                    <div className="station-meta-item">
                      <Clock size={14} />
                      <span className="meta-label">{t('devices.lastSeen')}:</span>
                      <strong>
                        {d.lastSeen
                          ? `${formatHistoryTimestamp(d.lastSeen, language)} (${formatRelativeTime(d.lastSeen, language)})`
                          : t('devices.neverSeen')}
                      </strong>
                    </div>
                  </div>

                  <div style={{ marginTop: 18, display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ flex: 1 }}
                      onClick={() => handleOpenEdit(d)}
                    >
                      <Edit2 size={15} /> {t('devices.editStation')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}
                      onClick={() => handleDelete(d)}
                      aria-label="Delete Station"
                      title={t('common.delete')}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 16 }}>
                    {d.loc}
                  </p>
                  <div style={{ fontSize: 13, color: 'var(--text-main)' }}>
                    {t('devices.managedBy')}: <strong>{d.responsible}</strong>
                  </div>

                  <div style={{ marginTop: 20, display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-ghost"
                      style={{ flex: 1 }}
                      onClick={() => handleOpenEdit(d)}
                    >
                      <Edit2 size={15} /> {t('devices.edit')}
                    </button>
                    <button
                      className="btn btn-ghost"
                      style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}
                      onClick={() => handleDelete(d)}
                      aria-label="Delete Device"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>

      <DeviceModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingDevice={editingDevice}
      />

      <TreatmentUnitModal
        isOpen={isUnitModalOpen}
        onClose={() => setIsUnitModalOpen(false)}
        editingUnit={editingUnit}
      />
    </div>
  );
}
