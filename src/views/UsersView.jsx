import React, { useState } from 'react';
import { UserPlus, Bell, Trash2, Edit2, Check, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import UserModal from '../components/UserModal';
import { formatHistoryTimestamp } from '../utils/calculations';

export default function UsersView() {
  const {
    t,
    language,
    hospitals,
    isSuperAdmin,
    user: currentUser,
    users,
    deleteUser,
    pendingUsers,
    acceptPendingUser,
    rejectPendingUser
  } = useApp();

  const [activeTab, setActiveTab] = useState('list'); // 'list' | 'requests'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [pendingRoles, setPendingRoles] = useState({});

  const isLineEmail = (email) => String(email || '').toLowerCase().endsWith('@line.hydro.local');

  const formatUserContact = (u) => {
    if (u?.authProvider === 'line' || isLineEmail(u?.email)) {
      return t('social.lineAccountLabel');
    }
    return u?.email || '-';
  };

  const renderProviderBadge = (u) => {
    const provider = u?.authProvider || (isLineEmail(u?.email) ? 'line' : 'email');
    if (provider === 'line') {
      return <span className="provider-badge line">LINE</span>;
    }
    if (provider === 'google') {
      return <span className="provider-badge google">Google</span>;
    }
    return null;
  };

  const handleOpenAdd = () => {
    setEditingUser(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (u) => {
    setEditingUser(u);
    setIsModalOpen(true);
  };

  const handleDelete = async (u) => {
    if (window.confirm(t('users.deleteConfirm'))) {
      const result = await deleteUser(u.id);
      if (!result?.ok) {
        if (result?.error === 'cannot_delete_self') {
          alert(t('alert.cannotDeleteSelf'));
        } else if (result?.error === 'superadmin_only') {
          alert(t('alert.superAdminOnly'));
        } else if (result?.error === 'last_superadmin') {
          alert(t('alert.lastSuperAdmin'));
        } else if (result?.error === 'permission_denied') {
          alert(t('alert.userPermissionDenied'));
        } else {
          alert(t('alert.deleteFailed'));
        }
      }
    }
  };

  const handleAccept = async (id) => {
    const chosenRole = pendingRoles[id] || 'user';
    const result = await acceptPendingUser(id, chosenRole);
    if (!result?.ok) {
      if (result?.error === 'duplicate_email') {
        alert(t('alert.duplicateEmail'));
      } else if (result?.error === 'permission_denied') {
        alert(t('alert.userPermissionDenied'));
      } else {
        alert(t('alert.saveFailed'));
      }
    }
  };

  const handleReject = async (id) => {
    const result = await rejectPendingUser(id);
    if (!result?.ok) {
      if (result?.error === 'permission_denied') {
        alert(t('alert.userPermissionDenied'));
      } else {
        alert(t('alert.deleteFailed'));
      }
    }
  };

  const getRoleLabel = (role) => {
    if (role === 'superadmin') return t('users.roleSuperAdmin');
    if (role === 'admin') return t('users.roleAdmin');
    if (role === 'viewer') return t('users.roleViewer');
    return t('users.roleUser');
  };

  const getHospitalLabel = (u) => {
    const matched = hospitals?.find((h) => h.hospital_id === u?.hospitalId);
    if (matched?.hospital_name) return `🏥 ${matched.hospital_name}`;
    if (!u?.hospital || u.hospital === 'pranangklao') return t('users.hospitalPranangklao');
    return `🏥 ${u.hospital}`;
  };

  const formatRequestDate = (timestamp) => formatHistoryTimestamp(timestamp, language);

  return (
    <div id="users-view" className="page-section active">
      <div className="page-header">
        <h1>{t('users.title')}</h1>
        <div className="actions">
          <button
            id="user-request-btn"
            className={`btn ${activeTab === 'requests' ? 'btn-primary' : 'btn-ghost'} notification-btn`}
            onClick={() => setActiveTab(activeTab === 'requests' ? 'list' : 'requests')}
          >
            <Bell size={18} />
            <span>{t('users.notifications')}</span>
            {pendingUsers.length > 0 && (
              <span className="notification-count">{pendingUsers.length}</span>
            )}
          </button>
          <button className="btn btn-primary" onClick={handleOpenAdd}>
            <UserPlus size={18} /> <span>{t('users.add')}</span>
          </button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <div id="users-list-panel">
          <div className="device-grid" id="user-list">
            {users.map((u) => {
              const role = u.role || 'user';
              const isSelf =
                currentUser &&
                (u.id === currentUser.id || u.email?.toLowerCase() === currentUser.email?.toLowerCase());
              const isProtectedSuperAdmin = !isSuperAdmin && role === 'superadmin';
              const canEdit = !isProtectedSuperAdmin;
              const canDelete = !isSelf && !isProtectedSuperAdmin;

              return (
                <div className="glass-card device-card" key={u.id}>
                  <div className="user-card-badges">
                    <div className={`user-role role-${role}`}>{getRoleLabel(role)}</div>
                    {renderProviderBadge(u)}
                  </div>
                  <div className="user-card-heading">
                    {u.avatarUrl && (
                      <img src={u.avatarUrl} alt={u.name} className="user-card-avatar" />
                    )}
                    <h3>{u.name}</h3>
                  </div>
                  <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 10, overflowWrap: 'anywhere' }}>
                    {formatUserContact(u)}
                  </p>
                  <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 10 }}>
                    {getHospitalLabel(u)}
                  </p>

                  <div style={{ marginTop: 20, display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-ghost"
                      style={{
                        flex: 1,
                        opacity: canEdit ? 1 : 0.45,
                        cursor: canEdit ? 'pointer' : 'not-allowed',
                      }}
                      disabled={!canEdit}
                      onClick={() => handleOpenEdit(u)}
                      title={isProtectedSuperAdmin ? t('alert.superAdminOnly') : undefined}
                    >
                      <Edit2 size={14} /> {t('users.editUser')}
                    </button>
                    <button
                      className="btn btn-ghost"
                      style={{
                        color: '#f87171',
                        borderColor: 'rgba(248,113,113,0.3)',
                        opacity: canDelete ? 1 : 0.4,
                        cursor: canDelete ? 'pointer' : 'not-allowed',
                      }}
                      disabled={!canDelete}
                      onClick={() => handleDelete(u)}
                      aria-label="Delete User"
                      title={
                        isSelf
                          ? t('alert.cannotDeleteSelf')
                          : isProtectedSuperAdmin
                            ? t('alert.superAdminOnly')
                            : undefined
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div id="user-requests-panel">
          <div className="glass-card request-header-card" style={{ marginBottom: 20 }}>
            <h3>{t('users.pendingTitle')}</h3>
            <p style={{ color: 'var(--text-muted)', marginTop: 8 }}>
              {t('users.pendingSubtitle')}
            </p>
          </div>

          <div className="device-grid" id="user-request-list">
            {pendingUsers.length === 0 ? (
              <div className="glass-card request-empty" style={{ gridColumn: '1 / -1', padding: 40 }}>
                {t('users.pendingEmpty')}
              </div>
            ) : (
              pendingUsers.map((p) => (
                <div className="glass-card device-card" key={p.id}>
                  <div className="user-card-badges">
                    <div className="user-role role-user">{t('users.pendingStatus')}</div>
                    {renderProviderBadge(p)}
                  </div>
                  <div className="user-card-heading">
                    {p.avatarUrl && (
                      <img src={p.avatarUrl} alt={p.name} className="user-card-avatar" />
                    )}
                    <h3>{p.name}</h3>
                  </div>
                  <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 10, overflowWrap: 'anywhere' }}>
                    {formatUserContact(p)}
                  </p>
                  <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 8 }}>
                    {getHospitalLabel(p)}
                  </p>
                  <p style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 12 }}>
                    {t('users.requestDate')}: {formatRequestDate(p.requestedAt)}
                  </p>

                  <div className="pending-role-row">
                    <label htmlFor={`pending-role-${p.id}`}>{t('users.assignRoleLabel')}</label>
                    <select
                      id={`pending-role-${p.id}`}
                      className="glass-input pending-role-select"
                      value={pendingRoles[p.id] || 'user'}
                      onChange={(e) =>
                        setPendingRoles((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                    >
                      <option value="user">{t('users.roleUser')}</option>
                      <option value="viewer">{t('users.roleViewer')}</option>
                      <option value="admin">{t('users.roleAdmin')}</option>
                    </select>
                  </div>

                  <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-primary"
                      style={{ flex: 1 }}
                      onClick={() => handleAccept(p.id)}
                    >
                      <Check size={16} /> {t('users.accept')}
                    </button>
                    <button
                      className="btn btn-ghost"
                      style={{ flex: 1, color: '#f87171', borderColor: 'rgba(248,113,113,0.4)' }}
                      onClick={() => handleReject(p.id)}
                    >
                      <X size={16} /> {t('users.reject')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <UserModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingUser={editingUser}
      />
    </div>
  );
}
