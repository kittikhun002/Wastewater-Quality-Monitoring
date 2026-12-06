import React, { useState } from 'react';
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
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import DeviceModal from '../components/DeviceModal';
import { formatHistoryTimestamp, formatRelativeTime } from '../utils/calculations';
import config from '../config';

export default function DevicesView() {
  const { t, language, isAdmin, devices, deleteDevice, refreshLiveData, isRefreshing } = useApp();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState(null);

  const isLiveMode = !config.isMockEnabled;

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
    </div>
  );
}
