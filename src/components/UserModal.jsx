import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import config from '../config';

export default function UserModal({ isOpen, onClose, editingUser }) {
  const { t, hospitals, isSuperAdmin, user: currentUser, addUser, updateUser } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('user');
  const [hospitalId, setHospitalId] = useState(1);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (editingUser) {
      setName(editingUser.name || '');
      setEmail(editingUser.email || '');
      setRole(editingUser.role || 'user');
      setHospitalId(editingUser.hospitalId ?? 1);
    } else {
      setName('');
      setEmail('');
      setRole('user');
      setHospitalId(currentUser?.hospitalId ?? 1);
    }
  }, [editingUser, isOpen, currentUser]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    if (!name.trim() || !email.trim()) {
      alert(t('alert.fillAll'));
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        role,
        hospitalId: Number(hospitalId) || 1,
      };
      const result = editingUser
        ? await updateUser(editingUser.id, payload)
        : await addUser(payload);

      if (!result?.ok) {
        if (result?.error === 'duplicate_email') {
          alert(t('alert.duplicateEmail'));
        } else if (result?.error === 'superadmin_only') {
          alert(t('alert.superAdminOnly'));
        } else if (result?.error === 'last_superadmin') {
          alert(t('alert.lastSuperAdmin'));
        } else if (result?.error === 'permission_denied') {
          alert(t('alert.userPermissionDenied'));
        } else {
          alert(t('alert.saveFailed'));
        }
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
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-card modal-content">
        <div className="modal-header">
          <h3 id="user-modal-title">
            {editingUser ? t('users.modalEditTitle') : t('users.modalAddTitle')}
          </h3>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-group">
              <label>{t('users.name')}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="glass-input"
              />
            </div>

            <div className="form-group">
              <label>{t('users.email')}</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="glass-input"
                placeholder="user@domain.com"
              />
              {editingUser?.authUserId && !config.isMockEnabled && (
                <small style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45, marginTop: 4, display: 'block' }}>
                  {t('users.authEmailEditHint')}
                </small>
              )}
            </div>

            <div className="form-group">
              <label>{t('users.role')}</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="glass-input"
              >
                {isSuperAdmin && <option value="superadmin">{t('users.roleSuperAdmin')}</option>}
                <option value="admin">{t('users.roleAdmin')}</option>
                <option value="user">{t('users.roleUser')}</option>
                <option value="viewer">{t('users.roleViewer')}</option>
              </select>
            </div>

            <div className="form-group">
              <label>{t('users.hospital')}</label>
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

            {!editingUser && !config.isMockEnabled && (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {t('users.preApproveHint')}
              </p>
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
