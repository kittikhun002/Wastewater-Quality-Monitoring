import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { formatHistoryTimestamp } from '../utils/calculations';

function decodeBasicEntities(text) {
  return String(text ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function renderSafeLogMessage(message) {
  const parts = String(message ?? '').split(/(<strong>[\s\S]*?<\/strong>)/g);
  return parts.map((part, i) => {
    if (part.startsWith('<strong>') && part.endsWith('</strong>')) {
      const inner = part.slice(8, -9);
      return <strong key={i}>{decodeBasicEntities(inner)}</strong>;
    }
    return <React.Fragment key={i}>{decodeBasicEntities(part)}</React.Fragment>;
  });
}

export default function LogsView() {
  const { t, language, logs } = useApp();
  const [filter, setFilter] = useState('ALL');

  const filteredLogs = useMemo(
    () => logs.filter((log) => filter === 'ALL' || log.type === filter),
    [logs, filter]
  );

  return (
    <div id="logs-view" className="page-section active">
      <div className="page-header">
        <h1>{t('logs.title')}</h1>
        <div className="actions">
          <select
            id="log-filter"
            className="glass-input"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            style={{ width: 'auto', minWidth: 200 }}
          >
            <option value="ALL">{t('logs.filterAll')}</option>
            <option value="CREATE USER">CREATE USER</option>
            <option value="UPDATE USER">UPDATE USER</option>
            <option value="DELETE USER">DELETE USER</option>
            <option value="CREATE DEVICE">CREATE DEVICE</option>
            <option value="UPDATE DEVICE">UPDATE DEVICE</option>
            <option value="DELETE DEVICE">DELETE DEVICE</option>
            <option value="MANUAL ENTRY">MANUAL ENTRY</option>
            <option value="TELEMETRY">TELEMETRY</option>
            <option value="LOGIN">LOGIN</option>
            <option value="LOGOUT">LOGOUT</option>
            <option value="SYSTEM">SYSTEM</option>
          </select>
        </div>
      </div>

      <div className="glass-card">
        <ul className="log-list" id="log-list">
          {filteredLogs.length === 0 ? (
            <li className="log-item" style={{ color: 'var(--text-muted)', textAlign: 'center', display: 'block' }}>
              {t('logs.empty')}
            </li>
          ) : (
            filteredLogs.map((log, index) => (
              <li className="log-item" key={log.id ?? `${log.timestamp}-${index}`}>
                <span className="time">{formatHistoryTimestamp(log.timestamp, language)}</span>
                <span>
                  <strong>[{log.type}]</strong>{' '}
                  <span>{renderSafeLogMessage(log.message)}</span>
                </span>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
