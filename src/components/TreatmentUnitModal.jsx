import React, { useEffect, useMemo, useState } from 'react';
import { X, Layers, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function TreatmentUnitModal({ isOpen, onClose, editingUnit = null }) {
  const {
    t,
    devices,
    rawTreatmentUnits,
    hospitals,
    user,
    addTreatmentUnit,
    updateTreatmentUnit,
  } = useApp();

  const [name, setName] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [preStationId, setPreStationId] = useState('');
  const [postStationId, setPostStationId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (editingUnit && !editingUnit.isVirtual) {
      setName(editingUnit.name || '');
      setLocationNote(editingUnit.locationNote || '');
      setPreStationId(editingUnit.preStationId ? String(editingUnit.preStationId) : '');
      setPostStationId(editingUnit.postStationId ? String(editingUnit.postStationId) : '');
    } else {
      setName('');
      setLocationNote('');
      setPreStationId('');
      setPostStationId('');
    }
  }, [isOpen, editingUnit]);

  const realStations = useMemo(
    () => (devices || []).filter((d) => d && d.fromSupabase && !d.isTest && d.stationId),
    [devices]
  );

  const preStations = useMemo(
    () => realStations.filter((d) => d.mode === 'before'),
    [realStations]
  );

  const postStations = useMemo(
    () => realStations.filter((d) => d.mode === 'after'),
    [realStations]
  );

  // Map stationId -> unit name that already uses it (excluding the unit currently being edited)
  const assignedByStationId = useMemo(() => {
    const map = new Map();
    for (const u of rawTreatmentUnits || []) {
      if (editingUnit && !editingUnit.isVirtual && String(u.id) === String(editingUnit.id)) continue;
      if (u.preStationId) map.set(Number(u.preStationId), u.name);
      if (u.postStationId) map.set(Number(u.postStationId), u.name);
    }
    return map;
  }, [rawTreatmentUnits, editingUnit]);

  if (!isOpen) return null;

  const isEdit = Boolean(editingUnit && !editingUnit.isVirtual);

  const mapError = (code) => {
    if (code === 'fill_all') return t('alert.fillAll');
    if (code === 'units_db_not_migrated') return t('units.errDbNotMigrated');
    if (code === 'duplicate_station_pair') return t('units.errDuplicateStation');
    if (code === 'distinct_stations_required') return t('units.errDistinctStations');
    if (code === 'permission_denied') return t('units.errPermissionDenied');
    return t('alert.saveFailed');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (!name.trim()) {
      setErrorMsg(t('alert.fillAll'));
      return;
    }

    setErrorMsg('');
    setIsSaving(true);
    try {
      const payload = {
        name: name.trim(),
        locationNote: locationNote.trim(),
        hospitalId: user?.hospitalId ?? hospitals?.[0]?.hospital_id ?? 1,
        preStationId: preStationId ? Number(preStationId) : null,
        postStationId: postStationId ? Number(postStationId) : null,
      };
      const res = isEdit
        ? await updateTreatmentUnit(editingUnit.id, payload)
        : await addTreatmentUnit(payload);

      if (!res?.ok) {
        setErrorMsg(mapError(res?.error));
        return;
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="glass-card modal-content" style={{ width: 'min(500px, 94vw)' }}>
        <div className="modal-header">
          <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Layers size={19} style={{ color: 'var(--primary)' }} />
            <span>{isEdit ? t('units.editUnit') : t('units.addUnit')}</span>
          </h3>
          <button type="button" className="close-btn" onClick={onClose} disabled={isSaving}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {errorMsg && (
              <div className="auth-alert error" role="alert" style={{ marginBottom: 0 }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>{t('units.nameLabel')}</label>
              <input
                type="text"
                className="glass-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('units.namePlaceholder')}
                required
                disabled={isSaving}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>{t('units.locationLabel')}</label>
              <input
                type="text"
                className="glass-input"
                value={locationNote}
                onChange={(e) => setLocationNote(e.target.value)}
                placeholder={t('units.locationPlaceholder')}
                disabled={isSaving}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>{t('units.preStationLabel')}</label>
              <select
                className="glass-input"
                value={preStationId}
                onChange={(e) => setPreStationId(e.target.value)}
                disabled={isSaving}
              >
                <option value="">{t('units.unassignedOption')}</option>
                {preStations.map((st) => {
                  const usedBy = assignedByStationId.get(Number(st.stationId));
                  return (
                    <option key={st.stationId} value={st.stationId} disabled={Boolean(usedBy)}>
                      {st.name} ({st.deviceCode}){usedBy ? ` — ${t('units.usedBy').replace('{unit}', usedBy)}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>{t('units.postStationLabel')}</label>
              <select
                className="glass-input"
                value={postStationId}
                onChange={(e) => setPostStationId(e.target.value)}
                disabled={isSaving}
              >
                <option value="">{t('units.unassignedOption')}</option>
                {postStations.map((st) => {
                  const usedBy = assignedByStationId.get(Number(st.stationId));
                  return (
                    <option key={st.stationId} value={st.stationId} disabled={Boolean(usedBy)}>
                      {st.name} ({st.deviceCode}){usedBy ? ` — ${t('units.usedBy').replace('{unit}', usedBy)}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {t('units.modalHint')}
            </p>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isSaving}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? t('login.processing') : t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
