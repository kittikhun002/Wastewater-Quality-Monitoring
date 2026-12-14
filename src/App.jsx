import React, { Suspense, lazy } from 'react';
import { useApp } from './context/AppContext';
import TopControls from './components/TopControls';
import TopNav from './components/TopNav';
import TwoFactorModal from './components/TwoFactorModal';
import LineAlertSettingsModal from './components/LineAlertSettingsModal';
import DisplayThresholdsModal from './components/DisplayThresholdsModal';
import LoginView from './views/LoginView';

const DashboardView = lazy(() => import('./views/DashboardView'));
const HistoryView = lazy(() => import('./views/HistoryView'));
const ManualEntryView = lazy(() => import('./views/ManualEntryView'));
const DevicesView = lazy(() => import('./views/DevicesView'));
const UsersView = lazy(() => import('./views/UsersView'));
const LogsView = lazy(() => import('./views/LogsView'));
const Pond3DView = lazy(() => import('./views/Pond3DView'));

function ViewFallback() {
  return (
    <div style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
      Loading...
    </div>
  );
}

export default function App() {
  const { isAuthenticated, authLoading, isAdmin, isViewer, currentView } = useApp();

  if (authLoading) {
    return (
      <div id="app" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
        Loading...
      </div>
    );
  }

  return (
    <div id="app">
      {!isAuthenticated ? (
        <>
          <TopControls floating />
          <LoginView />
        </>
      ) : (
        <section id="main-layout" className="view active">
          <TopNav />

          <main className="content">
            <div className="content-inner">

              <Suspense fallback={<ViewFallback />}>
                {currentView === 'dashboard' && <DashboardView />}
                {currentView === 'pond3d' && <Pond3DView />}
                {currentView === 'history' && <HistoryView />}
                {currentView === 'manual' && (!isViewer ? <ManualEntryView /> : <DashboardView />)}
                {currentView === 'devices' && (isAdmin ? <DevicesView /> : <DashboardView />)}
                {currentView === 'users' && (isAdmin ? <UsersView /> : <DashboardView />)}
                {currentView === 'logs' && (isAdmin ? <LogsView /> : <DashboardView />)}
              </Suspense>
            </div>
          </main>
          <TwoFactorModal />
          <LineAlertSettingsModal />
          <DisplayThresholdsModal />
        </section>
      )}
    </div>
  );
}
