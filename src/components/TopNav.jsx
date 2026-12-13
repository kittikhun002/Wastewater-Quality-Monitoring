import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  History,
  FilePlus,
  Settings,
  Users,
  Shield,
  ShieldCheck,
  Bell,
  LogOut,
  Droplets,
  ChevronDown,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import TopControls from './TopControls';
import config from '../config';

// แถบเมนูด้านบนแบบแคปซูล (แทน sidebar เดิม)
export default function TopNav() {
  const {
    t,
    hospitalName,
    isAdmin,
    isViewer,
    currentView,
    setCurrentView,
    logout,
    pendingUsers,
    user,
    mfaEnabled,
    setIsMfaModalOpen,
    alertSettings,
    setIsAlertModalOpen,
  } = useApp();
  const [openMenu, setOpenMenu] = useState(null); // 'admin' | 'user' | 'mobile' | null
  const rootRef = useRef(null);

  // ปิดเมนูเมื่อคลิกนอกแถบ หรือกด Esc
  useEffect(() => {
    if (!openMenu) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpenMenu(null);
    };
    const onKey = (e) => e.key === 'Escape' && setOpenMenu(null);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const go = (view) => {
    setCurrentView(view);
    setOpenMenu(null);
  };
  const toggle = (name) => setOpenMenu((cur) => (cur === name ? null : name));

  const mainItems = [
    { id: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { id: 'history', label: t('nav.history'), icon: History },
    ...(!isViewer ? [{ id: 'manual', label: t('nav.manual'), icon: FilePlus }] : []),
  ];
  const adminItems = isAdmin
    ? [
        { id: 'devices', label: t('nav.devices'), icon: Settings },
        { id: 'users', label: t('nav.users'), icon: Users, badge: pendingUsers.length },
        { id: 'logs', label: t('nav.logs'), icon: Shield },
      ]
    : [];
  const adminActive = adminItems.some((i) => i.id === currentView);
  const pendingCount = pendingUsers.length;

  const displayName = user?.name || user?.email || 'User';
  const isLineUser =
    user?.authProvider === 'line' ||
    String(user?.email || '').toLowerCase().endsWith('@line.hydro.local');
  const displaySubEmail = isLineUser ? t('social.lineAccountLabel') : user?.email;
  const renderAvatar = () =>
    user?.avatarUrl ? (
      <img src={user.avatarUrl} alt={displayName} className="user-avatar user-avatar-img" />
    ) : (
      <span className="user-avatar">{displayName.charAt(0)}</span>
    );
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

  const renderItem = (item, className) => {
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        className={`${className}${currentView === item.id ? ' active' : ''}`}
        onClick={() => go(item.id)}
      >
        <Icon size={16} />
        <span>{item.label}</span>
        {item.badge > 0 && <span className="notification-count">{item.badge}</span>}
      </button>
    );
  };

  return (
    <header className="topnav-wrap" ref={rootRef}>
      <div className="topnav">
        <button type="button" className="topnav-brand" onClick={() => go('dashboard')} aria-label="HydroMonitor">
          <span className="brand-mark" aria-hidden="true">
            <Droplets size={20} strokeWidth={2.2} />
          </span>
          <span className="brand-text">
            <span className="brand-name">
              HydroMonitor <span className="version">v{config.appVersion}</span>
            </span>
            <span className="brand-sub" title={hospitalName}>{hospitalName}</span>
          </span>
        </button>

        <nav className="topnav-links" aria-label={t('nav.menu')}>
          {mainItems.map((item) => renderItem(item, 'topnav-link'))}

          {adminItems.length > 0 && (
            <div
              className={`topnav-dropdown${openMenu === 'admin' ? ' open' : ''}`}
              onMouseEnter={() => setOpenMenu('admin')}
              onMouseLeave={() => setOpenMenu((cur) => (cur === 'admin' ? null : cur))}
            >
              <button
                type="button"
                className={`topnav-link${adminActive ? ' active' : ''}`}
                aria-expanded={openMenu === 'admin'}
                onClick={() => setOpenMenu('admin')} // เปิดอย่างเดียว (hover เปิดไว้แล้ว คลิกจะได้ไม่ปิดทันที)
              >
                <Shield size={16} />
                <span>{t('nav.adminSection')}</span>
                {pendingCount > 0 && <span className="notification-count">{pendingCount}</span>}
                <ChevronDown size={14} className="chev" />
              </button>
              <div className="topnav-menu">
                {adminItems.map((item) => renderItem(item, 'topnav-menu-item'))}
              </div>
            </div>
          )}
        </nav>

        <div className="topnav-right">
          <TopControls />

          <button
            type="button"
            className={`topnav-alert-btn${user?.lineUserId && alertSettings?.enabled ? ' active' : ''}`}
            onClick={() => {
              setOpenMenu(null);
              setIsAlertModalOpen(true);
            }}
            aria-label={t('alerts.menuLabel')}
            title={t('alerts.menuLabel')}
          >
            <Bell size={17} />
            {user?.lineUserId && alertSettings?.enabled && <span className="alert-active-dot" />}
          </button>

          <div className={`topnav-dropdown user${openMenu === 'user' ? ' open' : ''}`}>
            <button
              type="button"
              className="topnav-avatar"
              aria-expanded={openMenu === 'user'}
              onClick={() => toggle('user')}
              title={displayName}
            >
              {renderAvatar()}
              <ChevronDown size={14} className="chev" />
            </button>
            <div className="topnav-menu align-right">
              <div className="topnav-user">
                {renderAvatar()}
                <div className="user-meta">
                  <div className="user-name" title={displayName}>{displayName}</div>
                  {displaySubEmail && displaySubEmail !== displayName && (
                    <div className="user-email-text" title={displaySubEmail}>{displaySubEmail}</div>
                  )}
                  <div className="user-role-text">{roleLabel}</div>
                </div>
              </div>
              <div className="topnav-sep" />
              <button
                type="button"
                className="topnav-menu-item"
                onClick={() => {
                  setOpenMenu(null);
                  setIsAlertModalOpen(true);
                }}
              >
                <Bell size={16} style={{ color: user?.lineUserId && alertSettings?.enabled ? '#06C755' : undefined }} />
                <span>{t('alerts.menuLabel')}</span>
                <span className={`mfa-nav-pill ${user?.lineUserId && alertSettings?.enabled ? 'on' : 'off'}`}>
                  {user?.lineUserId && alertSettings?.enabled ? t('mfa.on') : t('mfa.off')}
                </span>
              </button>
              {!config.isMockEnabled && (
                <button
                  type="button"
                  className="topnav-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    setIsMfaModalOpen(true);
                  }}
                >
                  <ShieldCheck size={16} style={{ color: mfaEnabled ? 'var(--ok, #10b981)' : undefined }} />
                  <span>{t('mfa.menuLabel')}</span>
                  <span className={`mfa-nav-pill ${mfaEnabled ? 'on' : 'off'}`}>
                    {mfaEnabled ? t('mfa.on') : t('mfa.off')}
                  </span>
                </button>
              )}
              <button type="button" className="topnav-menu-item danger" onClick={logout}>
                <LogOut size={16} />
                <span>{t('nav.logout')}</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            className="topnav-burger"
            aria-expanded={openMenu === 'mobile'}
            aria-label={t('nav.menu')}
            onClick={() => toggle('mobile')}
          >
            {openMenu === 'mobile' ? <X size={18} /> : <Menu size={18} />}
            {pendingCount > 0 && openMenu !== 'mobile' && <span className="burger-dot" />}
          </button>
        </div>
      </div>

      {openMenu === 'mobile' && (
        <div className="topnav-mobile">
          <nav>
            {mainItems.map((item) => renderItem(item, 'topnav-menu-item'))}
            {adminItems.length > 0 && (
              <>
                <div className="topnav-mobile-label">{t('nav.adminSection')}</div>
                {adminItems.map((item) => renderItem(item, 'topnav-menu-item'))}
              </>
            )}
          </nav>
          <div className="topnav-sep" />
          <button
            type="button"
            className="topnav-menu-item"
            style={{ marginBottom: 6 }}
            onClick={() => {
              setOpenMenu(null);
              setIsAlertModalOpen(true);
            }}
          >
            <Bell size={16} style={{ color: user?.lineUserId && alertSettings?.enabled ? '#06C755' : undefined }} />
            <span>{t('alerts.menuLabel')}</span>
            <span className={`mfa-nav-pill ${user?.lineUserId && alertSettings?.enabled ? 'on' : 'off'}`}>
              {user?.lineUserId && alertSettings?.enabled ? t('mfa.on') : t('mfa.off')}
            </span>
          </button>
          {!config.isMockEnabled && (
            <button
              type="button"
              className="topnav-menu-item"
              style={{ marginBottom: 6 }}
              onClick={() => {
                setOpenMenu(null);
                setIsMfaModalOpen(true);
              }}
            >
              <ShieldCheck size={16} style={{ color: mfaEnabled ? 'var(--ok, #10b981)' : undefined }} />
              <span>{t('mfa.menuLabel')}</span>
              <span className={`mfa-nav-pill ${mfaEnabled ? 'on' : 'off'}`}>
                {mfaEnabled ? t('mfa.on') : t('mfa.off')}
              </span>
            </button>
          )}
          <div className="topnav-user">
            {renderAvatar()}
            <div className="user-meta">
              <div className="user-name">{displayName}</div>
              <div className="user-role-text">{roleLabel}</div>
            </div>
            <button type="button" className="btn-logout" onClick={logout} aria-label={t('nav.logout')} title={t('nav.logout')}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
