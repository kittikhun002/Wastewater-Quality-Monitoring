import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit2,
  Trash2,
  Cpu,
  PenLine,
  Layers,
  Plus,
} from 'lucide-react';

const PAGE_SIZE = 10;

function PaginationBar({ page, totalItems, pageSize, onPageChange, t }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0) return null;

  const startIdx = (page - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, page * pageSize);

  return (
    <div className="pagination-bar">
      <span className="pagination-info">
        {t('history.showing')
          .replace('{start}', startIdx)
          .replace('{end}', endIdx)
          .replace('{total}', totalItems)}
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-ghost pagination-btn"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={15} /> {t('history.prev')}
        </button>
        <span className="pagination-page">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          className="btn btn-ghost pagination-btn"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          {t('history.next')} <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

// "07 ธ.ค. 2569 14:28" → วันที่ / เวลา คนละบรรทัด (ตารางแคบ)
function renderStamp(label) {
  const m = /^(.*\S)\s+(\d{1,2}:\d{2})$/.exec(label || '');
  if (!m) return label;
  return (
    <span className="stamp">
      <span>{m[1]}</span> <span className="stamp-time">{m[2]}</span>
    </span>
  );
}

export default function HistoryDataTables({
  beforeData = [],
  afterData = [],
  isDaily = true,
  editable = false,
  theme = 'dark',
  t,
  resetKey = '',
  onAddLab,
  onEditManual,
  onDeleteManual,
}) {
  const [afterPage, setAfterPage] = useState(1);
  const [beforePage, setBeforePage] = useState(1);

  const isLight = theme === 'light';
  const showActionsCol = Boolean(isDaily && editable);

  useEffect(() => {
    setAfterPage(1);
    setBeforePage(1);
  }, [resetKey]);

  useEffect(() => {
    const maxAfter = Math.max(1, Math.ceil(afterData.length / PAGE_SIZE));
    if (afterPage > maxAfter) setAfterPage(maxAfter);
  }, [afterData.length, afterPage]);

  useEffect(() => {
    const maxBefore = Math.max(1, Math.ceil(beforeData.length / PAGE_SIZE));
    if (beforePage > maxBefore) setBeforePage(maxBefore);
  }, [beforeData.length, beforePage]);

  const afterPageRows = afterData.slice((afterPage - 1) * PAGE_SIZE, afterPage * PAGE_SIZE);
  const beforePageRows = beforeData.slice((beforePage - 1) * PAGE_SIZE, beforePage * PAGE_SIZE);

  const renderSourceBadge = (row) => {
    if (row.isCombined) {
      const tooltipParts = [
        t('history.sourceCombined'),
        row.stationName,
        row.recordedBy && `${t('history.recordedBy')}: ${row.recordedBy}`,
        row.sensorPh !== '-' && row.sensorPh !== row.ph && `${t('history.sourceSensor')} pH: ${row.sensorPh}`,
        row.sensorDo !== '-' && row.sensorDo !== row.do && `${t('history.sourceSensor')} DO: ${row.sensorDo}`,
      ].filter(Boolean);
      return (
        <span className="source-badge combined" title={tooltipParts.join(' · ')}>
          <Layers size={11} /> <span className="src-text">{t('history.sourceCombined')}</span>
        </span>
      );
    }
    if (row.isManual) {
      return (
        <span
          className="source-badge manual"
          title={[t('history.sourceManual'), row.recordedBy && `${t('history.recordedBy')}: ${row.recordedBy}`].filter(Boolean).join(' · ')}
        >
          <PenLine size={11} /> <span className="src-text">{t('history.sourceManual')}</span>
        </span>
      );
    }
    return (
      <span
        className={`source-badge ${row.isTestStation ? 'test' : 'sensor'}`}
        title={[row.isTestStation ? t('history.sourceTest') : t('history.sourceSensor'), row.stationName].filter(Boolean).join(' · ')}
      >
        <Cpu size={11} /> <span className="src-text">{row.isTestStation ? t('history.sourceTest') : t('history.sourceSensor')}</span>
      </span>
    );
  };

  const renderActionButtons = (row) => {
    if (row.hasManual && row.manualRecord) {
      return (
        <div className="row-actions">
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => onEditManual?.(row.manualRecord, row.sensorRecord || null)}
            title={row.isCombined ? t('history.editLabTitle') : t('devices.edit')}
            aria-label="Edit manual record"
          >
            <Edit2 size={14} />
          </button>
          <button
            type="button"
            className="icon-action-btn danger"
            onClick={() => onDeleteManual?.(row)}
            title={row.isCombined ? t('history.deleteLabTooltip') : t('common.delete')}
            aria-label="Delete manual record"
          >
            <Trash2 size={14} />
          </button>
        </div>
      );
    }

    if (row.hasSensor && !row.isTestStation && row.sensorRecord) {
      return (
        <div className="row-actions">
          <button
            type="button"
            className="icon-action-btn add-lab"
            onClick={() => onAddLab?.(row.sensorRecord)}
            title={t('history.addLabTooltip')}
            aria-label="Add lab data for this timestamp"
          >
            <Plus size={14} />
          </button>
        </div>
      );
    }

    return <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>—</span>;
  };

  const renderSection = (mode) => {
    const isAfter = mode === 'after';
    const rows = isAfter ? afterPageRows : beforePageRows;
    const total = isAfter ? afterData.length : beforeData.length;
    const phColor = isAfter ? (isLight ? '#0284c7' : '#38bdf8') : (isLight ? '#d97706' : '#f59e0b');
    const doColor = isAfter ? (isLight ? '#0d9488' : '#2dd4bf') : (isLight ? '#ea580c' : '#fb923c');

    return (
      <div className="history-section">
        <h2 className="dashboard-section-title">
          <span className={`section-tag ${mode}`}>{t(isAfter ? 'section.set1' : 'section.set2')}</span>
          <span className="section-hint">({total})</span>
          <span className="section-rule" />
        </h2>
        <div className="glass-card table-card">
          <h3>{t('history.dataLogs')}</h3>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  {isDaily && <th>{t('history.source')}</th>}
                  <th>pH</th>
                  <th>DO</th>
                  <th>SS</th>
                  <th>Nitrite</th>
                  <th>Nitrate</th>
                  <th>Phos.</th>
                  <th>Level (In/Out)</th>
                  {showActionsCol && <th>{t('history.actions')}</th>}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8 + (isDaily ? 1 : 0) + (showActionsCol ? 1 : 0)}
                      style={{ textAlign: 'center', color: 'var(--text-muted)' }}
                    >
                      {t('history.empty')}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id}>
                      <td>{renderStamp(row.label)}</td>
                      {isDaily && <td>{renderSourceBadge(row)}</td>}
                      <td><span style={{ color: phColor, fontWeight: 600 }}>{row.ph}</span></td>
                      <td><span style={{ color: doColor, fontWeight: 600 }}>{row.do}</span></td>
                      <td>{row.ss}</td>
                      <td>{row.nitrite}</td>
                      <td>{row.nitrate}</td>
                      <td>{row.phosphate}</td>
                      <td>{row.levelIn} / {row.levelOut}</td>
                      {showActionsCol && <td>{renderActionButtons(row)}</td>}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={isAfter ? afterPage : beforePage}
            totalItems={total}
            pageSize={PAGE_SIZE}
            onPageChange={isAfter ? setAfterPage : setBeforePage}
            t={t}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="history-split">
      {renderSection('before')}
      {renderSection('after')}
    </div>
  );
}
