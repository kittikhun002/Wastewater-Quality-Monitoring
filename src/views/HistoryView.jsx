import React, { useState, useMemo } from 'react';
import { Download, Search, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getProcessedHistoryViewData,
  exportHistoryCSV,
} from '../utils/calculations';
import PondTrendChart from '../components/PondTrendChart';
import HistoryDataTables from '../components/HistoryDataTables';
import TreatmentUnitBar from '../components/TreatmentUnitBar';
import { filterRecordsForUnit } from '../utils/treatmentUnits';
import config from '../config';

export default function HistoryView() {
  const {
    t,
    language,
    sensorHistory,
    manualHistory,
    treatmentUnits,
    activeUnit,
    historyViewMode,
    setHistoryViewMode,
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
  const sourceDataset = useMemo(() => {
    const rawSensor = rangedHistory !== null ? rangedHistory.sensorData : sensorHistory;
    const rawManual = rangedHistory !== null ? rangedHistory.manualData : manualHistory;
    return filterRecordsForUnit({
      sensorHistory: rawSensor,
      manualHistory: rawManual,
      activeUnit,
      allUnits: treatmentUnits,
      includeTestStations,
    }).historyData;
  }, [rangedHistory, sensorHistory, manualHistory, activeUnit, treatmentUnits, includeTestStations]);

  const afterViewData = useMemo(
    () => getProcessedHistoryViewData(sourceDataset, 'after', historyViewMode, language, activeFilters),
    [sourceDataset, historyViewMode, language, activeFilters]
  );

  const beforeViewData = useMemo(
    () => getProcessedHistoryViewData(sourceDataset, 'before', historyViewMode, language, activeFilters),
    [sourceDataset, historyViewMode, language, activeFilters]
  );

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
          setRangedHistory({
            sensorData: res.sensorData || [],
            manualData: res.manualData || [],
          });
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

  const isDaily = historyViewMode === 'daily';
  const resetKey = `${activeUnit?.id || 'default'}|${historyViewMode}|${appliedStartDate}|${appliedEndDate}|${sourceFilter}|${includeTestStations}`;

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

      <TreatmentUnitBar />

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

      {/* ตารางบันทึกข้อมูลแบบอ่านอย่างเดียว: ก่อนบำบัด (ซ้าย) | หลังบำบัด (ขวา) */}
      <HistoryDataTables
        beforeData={beforeViewData}
        afterData={afterViewData}
        isDaily={isDaily}
        editable={false}
        theme={theme}
        t={t}
        resetKey={resetKey}
      />
    </div>
  );
}
