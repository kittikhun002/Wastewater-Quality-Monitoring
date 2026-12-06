import React from 'react';
import {
  LayoutDashboard,
  History,
  FilePlus,
  Settings,
  Users,
  Shield,
  LogOut,
  Droplets
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import config from '../config';

export default function Sidebar() {
  const {
    t,
    hospitalName,
    isAdmin,
    isViewer,
    currentView,
    setCurrentView,
    isSidebarOpen,
    setIsSidebarOpen,
    logout,
    pendingUsers,
    user
  } = useApp();

  const displayName = user?.name || user?.email || 'User';
  const roleLabel =
    user?.role === 'superadmin'
      ? t('users.roleSuperAdmin')
      : user?.role === 'admin'
        ? t('users.roleAdmin')
        : user?.role === 'viewer'
          ? t('users.roleViewer')
          : user?.role === 'user'
            ? t('users.roleUser')
            : '';

  const handleNav = (viewId) => {
    setCurrentView(viewId);
    if (window.innerWidth <= 768) {
      setIsSidebarOpen(false);
    }
  };

  return (
    <>
      <div
        id="mobile-overlay"
        className={isSidebarOpen ? 'active' : ''}
        onClick={() => setIsSidebarOpen(false)}
      />
      <aside className={`sidebar glass-card ${isSidebarOpen ? 'active' : ''}`} id="sidebar">
        <div className="sidebar-header">
          <span className="brand-mark" aria-hidden="true">
            <Droplets size={22} strokeWidth={2.2} />
          </span>
          <div className="brand-text">
            <div className="brand-name">
              HydroMonitor <span className="version">v{config.appVersion}</span>
            </div>
            <div className="brand-sub" title={hospitalName}>{hospitalName}</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-label">{t('nav.menu')}</div>
          <button
            type="button"
            className={`nav-item ${currentView === 'dashboard' ? 'active' : ''}`}
            onClick={() => handleNav('dashboard')}
          >
            <LayoutDashboard size={18} />
            <span>{t('nav.dashboard')}</span>
          </button>

          <button
            type="button"
            className={`nav-item ${currentView === 'history' ? 'active' : ''}`}
            onClick={() => handleNav('history')}
          >
            <History size={18} />
            <span>{t('nav.history')}</span>
          </button>

          {!isViewer && (
            <button
              type="button"
              className={`nav-item ${currentView === 'manual' ? 'active' : ''}`}
              onClick={() => handleNav('manual')}
            >
              <FilePlus size={18} />
              <span>{t('nav.manual')}</span>
            </button>
          )}

          {isAdmin && (
            <div id="admin-menu">
              <div className="nav-divider">{t('nav.adminSection')}</div>

              <button
                type="button"
                className={`nav-item ${currentView === 'devices' ? 'active' : ''}`}
                onClick={() => handleNav('devices')}
              >
                <Settings size={18} />
                <span>{t('nav.devices')}</span>
              </button>

              <button
                type="button"
                className={`nav-item ${currentView === 'users' ? 'active' : ''}`}
                onClick={() => handleNav('users')}
                style={{ position: 'relative' }}
              >
                <Users size={18} />
                <span>{t('nav.users')}</span>
                {pendingUsers.length > 0 && (
                  <span className="notification-count" style={{ position: 'static', marginLeft: 'auto' }}>
                    {pendingUsers.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                className={`nav-item ${currentView === 'logs' ? 'active' : ''}`}
                onClick={() => handleNav('logs')}
              >
                <Shield size={18} />
                <span>{t('nav.logs')}</span>
              </button>
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <span className="user-avatar" aria-hidden="true">{displayName.charAt(0)}</span>
            <div className="user-meta">
              <div className="user-name" title={displayName}>{displayName}</div>
              {user?.email && user.email !== displayName && (
                <div className="user-email-text" title={user.email}>{user.email}</div>
              )}
              <div className="user-role-text">{roleLabel}</div>
            </div>
            <button
              className="btn-logout"
              onClick={logout}
              aria-label={t('nav.logout')}
              title={t('nav.logout')}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
