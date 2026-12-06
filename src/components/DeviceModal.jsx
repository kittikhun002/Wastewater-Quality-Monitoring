import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import config from '../config';

export default function DeviceModal({ isOpen, onClose, editingDevice }) {
  const { t, hospitals, addDevice, updateDevice } = useApp();

  const [name, setName] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [deviceType, setDeviceType] = useState('pre');
  const [hospitalId, setHospitalId] = useState(1);
  const [firmwareVersion, setFirmwareVersion] = useState('');
  const [responsible, setResponsible] = useState('');
  const [loc, setLoc] = useState('');
  const [status, setStatus] = useState('active');
  const [isSaving, setIsSaving] = useState(false);

  const isLiveMode = !config.isMockEnabled;
  const isLiveEdit = Boolean(isLiveMode && editingDevice?.fromSupabase);
  const isLiveAdd = Boolean(isLiveMode && !editingDevice);

  useEffect(() => {
    if (editingDevice) {
      setName(editingDevice.name || '');
      setDeviceCode(editingDevice.deviceCode && editingDevice.deviceCode !== '-' ? editingDevice.deviceCode : '');
      setDeviceType(editingDevice.deviceType === 'post' ? 'post' : 'pre');
      setHospitalId(editingDevice.hospitalId ?? 1);
      setFirmwareVersion(editingDevice.firmwareVersion || '');
      setResponsible(editingDevice.responsible || '');
      setLoc(editingDevice.loc || '');
      setStatus(editingDevice.status || 'active');
    } else {
      setName('');
      setDeviceCode('');
      setDeviceType('pre');
      setHospitalId(hospitals?.[0]?.hospital_id ?? 1);
      setFirmwareVersion('');
      setResponsible('');
      setLoc('');
      setStatus('active');
    }
  }, [editingDevice, isOpen, hospitals]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    // 1. Live mode: Admin & SuperAdmin edit all station fields in public.station
    if (isLiveEdit) {
      if (!name.trim() || !deviceCode.trim()) {
        alert(t('alert.fillAll'));
        return;
      }
      setIsSaving(true);
      try {
        const result = await updateDevice(editingDevice.id, {
          name: name.trim(),
          deviceCode: deviceCode.trim(),
          deviceType,
          hospitalId: Number(hospitalId) || 1,
          firmwareVersion: firmwareVersion.trim(),
        });
        if (!result?.ok) {
          if (result?.error === 'permission_denied') {
            alert(t('alert.stationUpdateDenied'));
          } else if (result?.error === 'duplicate_device_code') {
            alert(t('alert.duplicateDeviceCode'));
          } else {
            alert(t('alert.saveFailed'));
          }
          return;
        }
        onClose();
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // 2. Live mode: Admin & SuperAdmin add a new station into public.station
    if (isLiveAdd) {
      if (!name.trim() || !deviceCode.trim()) {
        alert(t('alert.fillAll'));
        return;
      }
      setIsSaving(true);
      try {
        const result = await addDevice({
          name: name.trim(),
          deviceCode: deviceCode.trim(),
          deviceType,
          hospitalId: Number(hospitalId) || 1,
          firmwareVersion: firmwareVersion.trim(),
        });
        if (!result?.ok) {
          if (result?.error === 'permission_denied') {
            alert(t('alert.stationInsertDenied'));
          } else if (result?.error === 'duplicate_device_code') {
            alert(t('alert.duplicateDeviceCode'));
          } else {
            alert(t('alert.saveFailed'));
          }
          return;
        }
        onClose();
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // 3. Offline mock mode
    if (!name.trim() || !responsible.trim() || !loc.trim()) {
      alert(t('alert.fillAll'));
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: name.trim(),
        responsible: responsible.trim(),
        loc: loc.trim(),
        status,
      };
      const result = editingDevice
        ? await updateDevice(editingDevice.id, payload)
        : await addDevice(payload);

      if (!result?.ok) {
        alert(t('alert.saveFailed'));
        return;
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const modalTitle = isLiveEdit
    ? t('devices.editStation')
    : isLiveAdd
      ? t('devices.addStation')
      : editingDevice
        ? t('devices.modalEditTitle')
        : t('devices.modalAddTitle');

  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-card modal-content">
        <div className="modal-header">
          <h3 id="modal-title">{modalTitle}</h3>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-group">
              <label>{t('devices.deviceName')}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isLiveAdd ? t('devices.stationNamePlaceholder') : undefined}
                required
                className="glass-input"
              />
            </div>

            {isLiveMode && (
              <>
                <div className="form-group">
                  <label>{t('devices.stationType')}</label>
                  <select
                    value={deviceType}
                    onChange={(e) => setDeviceType(e.target.value)}
                    className="glass-input"
                  >
                    <option value="pre">{t('section.set2')} (pre)</option>
                    <option value="post">{t('section.set1')} (post)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>{t('devices.deviceCode')}</label>
                  <input
                    type="text"
                    value={deviceCode}
                    onChange={(e) => setDeviceCode(e.target.value)}
                    placeholder="Water station Before 2"
                    required
                    className="glass-input"
                  />
                </div>

                <div className="form-group">
                  <label>{t('devices.hospital')}</label>
                  <select
                    value={hospitalId}
                    onChange={(e) => setHospitalId(Number(e.target.value))}
                    className="glass-input"
                  >
                    {(hospitals && hospitals.length > 0
                      ? hospitals
                      : [{ hospital_id: 1, hospital_name: t('users.hospitalPranangklao').replace(/^🏥\s*/, '') }]
                    ).map((h) => (
                      <option key={h.hospital_id} value={h.hospital_id}>
                        🏥 {h.hospital_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>{t('devices.firmware')}</label>
                  <input
                    type="text"
                    value={firmwareVersion}
                    onChange={(e) => setFirmwareVersion(e.target.value)}
                    placeholder={t('devices.firmwarePlaceholder')}
                    className="glass-input"
                  />
                </div>

                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {isLiveEdit ? t('devices.stationEditHint') : t('devices.stationAddHint')}
                </p>
              </>
            )}

            {!isLiveMode && (
              <>
                <div className="form-group">
                  <label>{t('devices.location')}</label>
                  <input
                    type="text"
                    value={loc}
                    onChange={(e) => setLoc(e.target.value)}
                    required
                    className="glass-input"
                  />
                </div>

                <div className="form-group">
                  <label>{t('devices.responsible')}</label>
                  <input
                    type="text"
                    value={responsible}
                    onChange={(e) => setResponsible(e.target.value)}
                    required
                    className="glass-input"
                  />
                </div>

                <div className="form-group">
                  <label>{t('devices.status')}</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="glass-input"
                  >
                    <option value="active">{t('devices.statusActive')}</option>
                    <option value="maintenance">{t('devices.statusMaintenance')}</option>
                    <option value="offline">{t('devices.statusOffline')}</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
