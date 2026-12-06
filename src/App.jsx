import React, { Suspense, lazy } from 'react';
import { useApp } from './context/AppContext';
import TopControls from './components/TopControls';
import Sidebar from './components/Sidebar';
import MobileHeader from './components/MobileHeader';
import LoginView from './views/LoginView';

const DashboardView = lazy(() => import('./views/DashboardView'));
const HistoryView = lazy(() => import('./views/HistoryView'));
const ManualEntryView = lazy(() => import('./views/ManualEntryView'));
const DevicesView = lazy(() => import('./views/DevicesView'));
const UsersView = lazy(() => import('./views/UsersView'));
const LogsView = lazy(() => import('./views/LogsView'));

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
          <Sidebar />

          <main className="content">
            <div className="content-inner">
              <div className="topbar">
                <MobileHeader />
                <TopControls />
              </div>

              <Suspense fallback={<ViewFallback />}>
                {currentView === 'dashboard' && <DashboardView />}
                {currentView === 'history' && <HistoryView />}
                {currentView === 'manual' && (!isViewer ? <ManualEntryView /> : <DashboardView />)}
                {currentView === 'devices' && (isAdmin ? <DevicesView /> : <DashboardView />)}
                {currentView === 'users' && (isAdmin ? <UsersView /> : <DashboardView />)}
                {currentView === 'logs' && (isAdmin ? <LogsView /> : <DashboardView />)}
              </Suspense>
            </div>
          </main>
        </section>
      )}
    </div>
  );
}
