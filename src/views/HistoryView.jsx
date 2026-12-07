import React, { useEffect, useState, useMemo } from 'react';
import {
  Download,
  Search,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Trash2,
  Cpu,
  PenLine,
  Layers,
  Plus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getProcessedHistoryViewData,
  exportHistoryCSV,
} from '../utils/calculations';
import ManualEditModal from '../components/ManualEditModal';
import PondTrendChart from '../components/PondTrendChart';
import config from '../config';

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

export default function HistoryView() {
  const {
    t,
    language,
    isViewer,
    historyData,
    historyViewMode,
    setHistoryViewMode,
    deleteHistoryRecord,
    queryHistoryDateRange,
    theme,
  } = useApp();

  // Filter states
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [appliedStartDate, setAppliedStartDate] = useState('');
  const [appliedEndDate, setAppliedEndDate] = useState('');
  const [rangedHistory, setRangedHistory] = useState(null);
  const [isFiltering, setIsFiltering] = useState(false);
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'sensor' | 'manual'
  const [includeTestStations, setIncludeTestStations] = useState(false);

  // Pagination states
  const [afterPage, setAfterPage] = useState(1);
  const [beforePage, setBeforePage] = useState(1);

  // Manual add/edit modal state: { editingRecord, sensorContext } | null
  const [modalState, setModalState] = useState(null);

  const isLight = theme === 'light';

  const activeFilters = useMemo(
    () => ({
      startDate: appliedStartDate || null,
      endDate: appliedEndDate || null,
      source: sourceFilter,
      includeTestStations,
    }),
    [appliedStartDate, appliedEndDate, sourceFilter, includeTestStations]
  );

  // Use isolated rangedHistory when a date range is active so live Dashboard & 60s poll stay unaffected
  const sourceDataset = rangedHistory !== null ? rangedHistory : historyData;

  const afterViewData = useMemo(
    () => getProcessedHistoryViewData(sourceDataset, 'after', historyViewMode, language, activeFilters),
    [sourceDataset, historyViewMode, language, activeFilters]
  );

  const beforeViewData = useMemo(
    () => getProcessedHistoryViewData(sourceDataset, 'before', historyViewMode, language, activeFilters),
    [sourceDataset, historyViewMode, language, activeFilters]
  );

  // Reset pagination when filters or mode change
  useEffect(() => {
    setAfterPage(1);
    setBeforePage(1);
  }, [historyViewMode, appliedStartDate, appliedEndDate, sourceFilter, includeTestStations]);

  // Clamp page index if items shrink (e.g. after delete)
  useEffect(() => {
    const maxAfter = Math.max(1, Math.ceil(afterViewData.length / PAGE_SIZE));
    if (afterPage > maxAfter) setAfterPage(maxAfter);
  }, [afterViewData.length, afterPage]);

  useEffect(() => {
    const maxBefore = Math.max(1, Math.ceil(beforeViewData.length / PAGE_SIZE));
    if (beforePage > maxBefore) setBeforePage(maxBefore);
  }, [beforeViewData.length, beforePage]);

  const handleApplyDateFilter = async (e) => {
    e.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      alert(t('history.invalidDateRange'));
      return;
    }
    setAppliedStartDate(startDate);
    setAppliedEndDate(endDate);

    if (!startDate && !endDate) {
      setRangedHistory(null);
      return;
    }

    if (!config.isMockEnabled) {
      setIsFiltering(true);
      try {
        const res = await queryHistoryDateRange({
          startDate: startDate || null,
          endDate: endDate || null,
        });
        if (res?.data !== null) {
          setRangedHistory(res.data);
        }
      } finally {
        setIsFiltering(false);
      }
    }
  };

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    setAppliedStartDate('');
    setAppliedEndDate('');
    setRangedHistory(null);
    setSourceFilter('all');
    setIncludeTestStations(false);
  };

  const handleDeleteManual = async (row) => {
    const targetManual = row?.manualRecord || (row?.isManual ? row.rawRecord : null);
    if (!targetManual) return;
    const confirmMsg = row.isCombined
      ? t('history.deleteCombinedLabConfirm')
      : t('history.deleteManualConfirm');
    if (!window.confirm(confirmMsg)) return;
    const result = await deleteHistoryRecord(targetManual);
    if (!result?.ok) {
      alert(t('alert.deleteFailed'));
      return;
    }
    if (rangedHistory !== null) {
      setRangedHistory((prev) => (prev ? prev.filter((item) => item.id !== targetManual.id) : prev));
    }
  };

  const handleModalSaved = (savedRecord, actionType) => {
    if (rangedHistory !== null && savedRecord) {
      if (actionType === 'add') {
        setRangedHistory((prev) =>
          prev ? [savedRecord, ...prev.filter((item) => item.id !== savedRecord.id)] : prev
        );
      } else {
        setRangedHistory((prev) =>
          prev ? prev.map((item) => (item.id === savedRecord.id ? savedRecord : item)) : prev
        );
      }
    }
  };

  const isDaily = historyViewMode === 'daily';
  const showActionsCol = isDaily && !isViewer;

  const afterPageRows = afterViewData.slice((afterPage - 1) * PAGE_SIZE, afterPage * PAGE_SIZE);
  const beforePageRows = beforeViewData.slice((beforePage - 1) * PAGE_SIZE, beforePage * PAGE_SIZE);

  // "07 ธ.ค. 2569 14:28" → วันที่ / เวลา คนละบรรทัด (ตารางแคบ)
  const renderStamp = (label) => {
    const m = /^(.*\S)\s+(\d{1,2}:\d{2})$/.exec(label || '');
    if (!m) return label;
    return (
      <span className="stamp">
        <span>{m[1]}</span> <span className="stamp-time">{m[2]}</span>
      </span>
    );
  };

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
            onClick={() =>
              setModalState({
                editingRecord: row.manualRecord,
                sensorContext: row.sensorRecord || null,
              })
            }
            title={row.isCombined ? t('history.editLabTitle') : t('devices.edit')}
            aria-label="Edit manual record"
          >
            <Edit2 size={14} />
          </button>
          <button
            type="button"
            className="icon-action-btn danger"
            onClick={() => handleDeleteManual(row)}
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
            onClick={() =>
              setModalState({
                editingRecord: null,
                sensorContext: row.sensorRecord,
              })
            }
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

  // ตารางของแต่ละบ่อ (ใช้ร่วมกันทั้งสองฝั่ง)
  const renderSection = (mode) => {
    const isAfter = mode === 'after';
    const rows = isAfter ? afterPageRows : beforePageRows;
    const total = isAfter ? afterViewData.length : beforeViewData.length;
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
    <div id="history-view" className="page-section active">
      <div className="page-header">
        <div>
          <h1>{t('history.title')}</h1>
          <p>{t('history.subtitle')}</p>
        </div>

        <div className="actions">
          <button
            className={`btn ${historyViewMode === 'daily' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setHistoryViewMode('daily')}
          >
            {t('history.daily')}
          </button>
          <button
            className={`btn ${historyViewMode === 'monthly' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setHistoryViewMode('monthly')}
          >
            {t('history.monthly')}
          </button>
          <button
            className="btn btn-primary"
            onClick={() => exportHistoryCSV(sourceDataset, language, historyViewMode, activeFilters)}
          >
            <Download size={16} /> {t('history.export')}
          </button>
        </div>
      </div>

      {/* Filter Bar: Date Range, Source Filter, Test Station Toggle */}
      <form className="glass-card history-filter-bar" onSubmit={handleApplyDateFilter}>
        <div className="filter-field">
          <label htmlFor="history-start-date">{t('history.startDate')}</label>
          <input
            id="history-start-date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="glass-input filter-input"
          />
        </div>

        <div className="filter-field">
          <label htmlFor="history-end-date">{t('history.endDate')}</label>
          <input
            id="history-end-date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="glass-input filter-input"
          />
        </div>

        <div className="filter-field">
          <label htmlFor="history-source-filter">{t('history.source')}</label>
          <select
            id="history-source-filter"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="glass-input filter-input"
          >
            <option value="all">{t('history.sourceAll')}</option>
            <option value="sensor">{t('history.sourceSensor')}</option>
            <option value="manual">{t('history.sourceManual')}</option>
          </select>
        </div>

        <label className="filter-checkbox">
          <input
            type="checkbox"
            checked={includeTestStations}
            onChange={(e) => setIncludeTestStations(e.target.checked)}
          />
          <span>{t('history.includeTest')}</span>
        </label>

        <div className="filter-buttons">
          <button type="submit" className="btn btn-primary" disabled={isFiltering}>
            <Search size={15} /> {t('history.applyFilter')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleResetFilters} disabled={isFiltering}>
            <RotateCcw size={15} /> {t('manual.reset')}
          </button>
        </div>
      </form>

      {/* กราฟแนวโน้ม: เลือกบ่อก่อน / บ่อหลัง / เปรียบเทียบ */}
      <PondTrendChart
        afterData={afterViewData}
        beforeData={beforeViewData}
        viewMode={historyViewMode}
        language={language}
        theme={theme}
        t={t}
      />

      {/* ตารางบันทึกข้อมูล: ก่อนบำบัด (ซ้าย) | หลังบำบัด (ขวา) เรียงเหมือนกราฟเปรียบเทียบ */}
      <div className="history-split">
        {renderSection('before')}
        {renderSection('after')}
      </div>

      <ManualEditModal
        isOpen={Boolean(modalState)}
        onClose={() => setModalState(null)}
        editingRecord={modalState?.editingRecord || null}
        sensorContext={modalState?.sensorContext || null}
        onSaved={handleModalSaved}
      />
    </div>
  );
}
