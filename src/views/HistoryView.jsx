import React, { useEffect, useRef, useState, useMemo } from 'react';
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
} from 'lucide-react';
import { ChartJS, ensureChartRegistered } from '../utils/chartSetup';
import { useApp } from '../context/AppContext';
import {
  getProcessedHistoryViewData,
  exportHistoryCSV,
} from '../utils/calculations';
import ManualEditModal from '../components/ManualEditModal';
import config from '../config';

ensureChartRegistered();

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

  // Manual edit modal state
  const [editingRecord, setEditingRecord] = useState(null);

  const isLight = theme === 'light';
  const labelColor = isLight ? '#475569' : '#94a3b8';
  const gridColor = isLight ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.06)';
  const tooltipBg = isLight ? '#ffffff' : '#1e293b';
  const tooltipTitle = isLight ? '#0f172a' : '#f8fafc';
  const tooltipBody = isLight ? '#334155' : '#cbd5e1';
  const tooltipBorder = isLight ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.1)';
  const beforePhLabel = t('history.beforePh');

  const chartAfterRef = useRef(null);
  const chartBeforeRef = useRef(null);
  const chartInstanceAfter = useRef(null);
  const chartInstanceBefore = useRef(null);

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
    if (!row?.isManual || !row.rawRecord) return;
    if (!window.confirm(t('history.deleteManualConfirm'))) return;
    const result = await deleteHistoryRecord(row.rawRecord);
    if (!result?.ok) {
      alert(t('alert.deleteFailed'));
      return;
    }
    if (rangedHistory !== null) {
      setRangedHistory((prev) => (prev ? prev.filter((item) => item.id !== row.id) : prev));
    }
  };

  const handleEditSaved = (updatedRecord) => {
    if (rangedHistory !== null && updatedRecord) {
      setRangedHistory((prev) =>
        prev ? prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item)) : prev
      );
    }
  };

  // Line Chart 1: หลังบำบัด (After Treatment: pH & DO)
  useEffect(() => {
    if (!chartAfterRef.current) return;

    const chartData = [...afterViewData].reverse();
    const labels = chartData.map((d) => d.chartLabel);
    const phData = chartData.map((d) => d.chartPh);
    const doData = chartData.map((d) => d.chartDo);

    const phColor = isLight ? '#0284c7' : '#38bdf8';
    const phBg = isLight ? 'rgba(2, 132, 199, 0.12)' : 'rgba(56, 189, 248, 0.1)';
    const doColor = isLight ? '#0d9488' : '#2dd4bf';
    const doBg = isLight ? 'rgba(13, 148, 136, 0.12)' : 'rgba(45, 212, 191, 0.1)';

    if (chartInstanceAfter.current) {
      const chart = chartInstanceAfter.current;
      chart.data.labels = labels;
      chart.data.datasets[0].data = phData;
      chart.data.datasets[0].borderColor = phColor;
      chart.data.datasets[0].backgroundColor = phBg;
      chart.data.datasets[1].data = doData;
      chart.data.datasets[1].borderColor = doColor;
      chart.data.datasets[1].backgroundColor = doBg;
      chart.options.plugins.legend.labels.color = labelColor;
      chart.options.plugins.tooltip.backgroundColor = tooltipBg;
      chart.options.plugins.tooltip.titleColor = tooltipTitle;
      chart.options.plugins.tooltip.bodyColor = tooltipBody;
      chart.options.plugins.tooltip.borderColor = tooltipBorder;
      chart.options.scales.y.grid.color = gridColor;
      chart.options.scales.y.ticks.color = labelColor;
      chart.options.scales.x.ticks.color = labelColor;
      chart.update('none');
      return;
    }

    const ctx = chartAfterRef.current.getContext('2d');
    chartInstanceAfter.current = new ChartJS(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'pH',
            data: phData,
            borderColor: phColor,
            backgroundColor: phBg,
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 6,
          },
          {
            label: 'DO (mg/L)',
            data: doData,
            borderColor: doColor,
            backgroundColor: doBg,
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { labels: { color: labelColor } },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: tooltipTitle,
            bodyColor: tooltipBody,
            borderColor: tooltipBorder,
            borderWidth: 1,
          },
        },
        scales: {
          y: {
            grid: { color: gridColor },
            ticks: { color: labelColor },
          },
          x: {
            grid: { display: false },
            ticks: { color: labelColor },
          },
        },
      },
    });
  }, [afterViewData, labelColor, gridColor, tooltipBg, tooltipTitle, tooltipBody, tooltipBorder, isLight]);

  // Line Chart 2: ก่อนบำบัด (Before Treatment: pH & DO)
  useEffect(() => {
    if (!chartBeforeRef.current) return;

    const chartData = [...beforeViewData].reverse();
    const labels = chartData.map((d) => d.chartLabel);
    const phData = chartData.map((d) => d.chartPh);
    const doData = chartData.map((d) => d.chartDo);

    const beforeColor = isLight ? '#d97706' : '#f59e0b';
    const beforeBg = isLight ? 'rgba(217, 119, 6, 0.12)' : 'rgba(245, 158, 11, 0.1)';
    const beforeDoColor = isLight ? '#ea580c' : '#fb923c';
    const beforeDoBg = isLight ? 'rgba(234, 88, 12, 0.12)' : 'rgba(251, 146, 60, 0.1)';

    if (chartInstanceBefore.current) {
      const chart = chartInstanceBefore.current;
      chart.data.labels = labels;
      chart.data.datasets[0].label = beforePhLabel;
      chart.data.datasets[0].data = phData;
      chart.data.datasets[0].borderColor = beforeColor;
      chart.data.datasets[0].backgroundColor = beforeBg;
      chart.data.datasets[1].data = doData;
      chart.data.datasets[1].borderColor = beforeDoColor;
      chart.data.datasets[1].backgroundColor = beforeDoBg;
      chart.options.plugins.legend.labels.color = labelColor;
      chart.options.plugins.tooltip.backgroundColor = tooltipBg;
      chart.options.plugins.tooltip.titleColor = tooltipTitle;
      chart.options.plugins.tooltip.bodyColor = tooltipBody;
      chart.options.plugins.tooltip.borderColor = tooltipBorder;
      chart.options.scales.y.grid.color = gridColor;
      chart.options.scales.y.ticks.color = labelColor;
      chart.options.scales.x.ticks.color = labelColor;
      chart.update('none');
      return;
    }

    const ctx = chartBeforeRef.current.getContext('2d');
    chartInstanceBefore.current = new ChartJS(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: beforePhLabel,
            data: phData,
            borderColor: beforeColor,
            backgroundColor: beforeBg,
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 6,
          },
          {
            label: 'DO (mg/L)',
            data: doData,
            borderColor: beforeDoColor,
            backgroundColor: beforeDoBg,
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { labels: { color: labelColor } },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: tooltipTitle,
            bodyColor: tooltipBody,
            borderColor: tooltipBorder,
            borderWidth: 1,
          },
        },
        scales: {
          y: {
            grid: { color: gridColor },
            ticks: { color: labelColor },
          },
          x: {
            grid: { display: false },
            ticks: { color: labelColor },
          },
        },
      },
    });
  }, [beforeViewData, beforePhLabel, labelColor, gridColor, tooltipBg, tooltipTitle, tooltipBody, tooltipBorder, isLight]);

  useEffect(() => () => {
    if (chartInstanceAfter.current) {
      chartInstanceAfter.current.destroy();
      chartInstanceAfter.current = null;
    }
    if (chartInstanceBefore.current) {
      chartInstanceBefore.current.destroy();
      chartInstanceBefore.current = null;
    }
  }, []);

  const isDaily = historyViewMode === 'daily';
  const showActionsCol = isDaily && !isViewer;

  const afterPageRows = afterViewData.slice((afterPage - 1) * PAGE_SIZE, afterPage * PAGE_SIZE);
  const beforePageRows = beforeViewData.slice((beforePage - 1) * PAGE_SIZE, beforePage * PAGE_SIZE);

  const renderSourceBadge = (row) => {
    if (row.isManual) {
      return (
        <span
          className="source-badge manual"
          title={row.recordedBy ? `${t('history.recordedBy')}: ${row.recordedBy}` : undefined}
        >
          <PenLine size={11} /> {t('history.sourceManual')}
        </span>
      );
    }
    return (
      <span
        className={`source-badge ${row.isTestStation ? 'test' : 'sensor'}`}
        title={row.stationName || undefined}
      >
        <Cpu size={11} /> {row.isTestStation ? t('history.sourceTest') : t('history.sourceSensor')}
      </span>
    );
  };

  const renderActionButtons = (row) => {
    if (!row.isManual) {
      return <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>—</span>;
    }
    return (
      <div className="row-actions">
        <button
          type="button"
          className="icon-action-btn"
          onClick={() => setEditingRecord(row.rawRecord)}
          title={t('devices.edit')}
          aria-label="Edit manual record"
        >
          <Edit2 size={14} />
        </button>
        <button
          type="button"
          className="icon-action-btn danger"
          onClick={() => handleDeleteManual(row)}
          title={t('common.delete')}
          aria-label="Delete manual record"
        >
          <Trash2 size={14} />
        </button>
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

      {/* SECTION 1: หลังบำบัด */}
      <div className="history-section">
        <h2 className="dashboard-section-title">
          <span className="section-tag after">{t('section.set1')}</span>
          <span className="section-hint">({afterViewData.length})</span>
          <span className="section-rule" />
        </h2>
        <div className="glass-card chart-card">
          <canvas ref={chartAfterRef} />
        </div>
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
                {afterPageRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8 + (isDaily ? 1 : 0) + (showActionsCol ? 1 : 0)}
                      style={{ textAlign: 'center', color: 'var(--text-muted)' }}
                    >
                      {t('history.empty')}
                    </td>
                  </tr>
                ) : (
                  afterPageRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.label}</td>
                      {isDaily && <td>{renderSourceBadge(row)}</td>}
                      <td><span style={{ color: isLight ? '#0284c7' : '#38bdf8', fontWeight: 600 }}>{row.ph}</span></td>
                      <td><span style={{ color: isLight ? '#0d9488' : '#2dd4bf', fontWeight: 600 }}>{row.do}</span></td>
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
            page={afterPage}
            totalItems={afterViewData.length}
            pageSize={PAGE_SIZE}
            onPageChange={setAfterPage}
            t={t}
          />
        </div>
      </div>

      {/* SECTION 2: ก่อนบำบัด */}
      <div className="history-section">
        <h2 className="dashboard-section-title">
          <span className="section-tag before">{t('section.set2')}</span>
          <span className="section-hint">({beforeViewData.length})</span>
          <span className="section-rule" />
        </h2>
        <div className="glass-card chart-card">
          <canvas ref={chartBeforeRef} />
        </div>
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
                {beforePageRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8 + (isDaily ? 1 : 0) + (showActionsCol ? 1 : 0)}
                      style={{ textAlign: 'center', color: 'var(--text-muted)' }}
                    >
                      {t('history.empty')}
                    </td>
                  </tr>
                ) : (
                  beforePageRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.label}</td>
                      {isDaily && <td>{renderSourceBadge(row)}</td>}
                      <td><span style={{ color: isLight ? '#d97706' : '#f59e0b', fontWeight: 600 }}>{row.ph}</span></td>
                      <td><span style={{ color: isLight ? '#ea580c' : '#fb923c', fontWeight: 600 }}>{row.do}</span></td>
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
            page={beforePage}
            totalItems={beforeViewData.length}
            pageSize={PAGE_SIZE}
            onPageChange={setBeforePage}
            t={t}
          />
        </div>
      </div>

      <ManualEditModal
        isOpen={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        editingRecord={editingRecord}
        onSaved={handleEditSaved}
      />
    </div>
  );
}
