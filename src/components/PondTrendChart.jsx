import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getRelativePosition } from 'chart.js/helpers';
import { ChartJS, Interaction, ensureChartRegistered } from '../utils/chartSetup';
import { useApp } from '../context/AppContext';

ensureChartRegistered();

// สีประจำบ่อ (ตรวจด้วย dataviz validator แล้ว: แยกได้ทั้งคนปกติและตาบอดสี, ผ่านทั้งโหมดสว่าง/มืด)
const COLORS = {
  light: { pre: '#d97706', post: '#0891b2' },
  dark: { pre: '#d9850a', post: '#14a7c4' },
};
const DEFAULT_STD = {
  pre: { ph: [6, 8.5], doMin: 2, doMax: null },
  post: { ph: [6, 8.5], doMin: 5, doMax: null },
};
const OK_BAND = { light: 'rgba(22, 163, 74, 0.08)', dark: 'rgba(74, 222, 128, 0.07)' };

// โหมด hover: จุดที่ใกล้เคอร์เซอร์ที่สุด "ของแต่ละเส้น" (สองบ่อมีเวลาวัดไม่ตรงกันเป๊ะ)
if (!Interaction.modes.nearestPerDataset) {
  Interaction.modes.nearestPerDataset = (chart, e) => {
    const pos = getRelativePosition(e, chart);
    const items = [];
    chart.data.datasets.forEach((ds, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;
      let best = null;
      let bestDist = Infinity;
      meta.data.forEach((el, index) => {
        if (ds.data[index]?.y === null || ds.data[index]?.y === undefined) return;
        const d = Math.abs(el.x - pos.x);
        if (d < bestDist) {
          bestDist = d;
          best = { element: el, datasetIndex, index };
        }
      });
      if (best && bestDist < 48) items.push(best);
    });
    return items;
  };
}

// แถบช่วงมาตรฐาน + เส้นเกณฑ์ (วาดก่อนเส้นข้อมูล) และเส้น crosshair (วาดหลัง)
const guidesPlugin = {
  id: 'pondGuides',
  beforeDatasetsDraw(chart, _args, opts) {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea) return;
    const y = scales.y;
    ctx.save();
    for (const band of opts.bands || []) {
      const top = y.getPixelForValue(Math.min(band.hi, y.max));
      const bottom = y.getPixelForValue(Math.max(band.lo, y.min));
      ctx.fillStyle = band.color;
      ctx.fillRect(chartArea.left, top, chartArea.right - chartArea.left, bottom - top);
    }
    for (const line of opts.lines || []) {
      if (line.y < y.min || line.y > y.max) continue;
      const py = Math.round(y.getPixelForValue(line.y)) + 0.5;
      ctx.strokeStyle = line.color;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, py);
      ctx.lineTo(chartArea.right, py);
      ctx.stroke();
      if (line.label) {
        ctx.setLineDash([]);
        ctx.font = '500 11px "IBM Plex Sans Thai", system-ui, sans-serif';
        ctx.fillStyle = opts.textColor;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(line.label, chartArea.right - 4, py - 3);
      }
    }
    ctx.restore();
  },
  afterDatasetsDraw(chart, _args, opts) {
    const active = chart.tooltip?.getActiveElements?.() || [];
    if (!active.length) return;
    const { ctx, chartArea } = chart;
    const x = Math.round(active[0].element.x) + 0.5;
    ctx.save();
    ctx.strokeStyle = opts.crosshairColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

// แปลงแถวประวัติเป็นจุด {x: เวลา, y: ค่า} เรียงตามเวลา และใส่ช่องว่างเมื่อข้อมูลขาดช่วง
function toPoints(rows, field) {
  const pts = [];
  for (const r of rows || []) {
    const ts = Date.parse(r.timestamp);
    const v = r[field];
    if (!Number.isFinite(ts) || v === null || v === undefined) continue;
    pts.push({ x: ts, y: v });
  }
  pts.sort((a, b) => a.x - b.x);
  if (pts.length < 3) return pts;
  const gaps = pts.slice(1).map((p, i) => p.x - pts[i].x).sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)] || 0;
  const limit = median * 3;
  if (!limit) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].x - pts[i - 1].x > limit) out.push({ x: pts[i - 1].x + 1, y: null }); // เส้นขาด = ไม่มีข้อมูลช่วงนั้น
    out.push(pts[i]);
  }
  return out;
}

function formatTick(ts, spanMs, viewMode, lang) {
  const d = new Date(ts);
  const locale = lang === 'th' ? 'th-TH' : 'en-GB';
  if (viewMode === 'monthly') return d.toLocaleDateString(locale, { month: 'short', year: '2-digit' });
  if (spanMs <= 2 * 86400000) return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
function formatTooltipTitle(ts, viewMode, lang) {
  const d = new Date(ts);
  const locale = lang === 'th' ? 'th-TH' : 'en-GB';
  if (viewMode === 'monthly') return d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  return d.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// scaleSeries: ชุดข้อมูลที่ใช้คำนวณช่วงแกน (โหมดเปรียบเทียบซ้าย-ขวา ใช้ทั้งสองบ่อ ให้สเกลเท่ากัน)
function MetricChart({ metric, series, scaleSeries, viewMode, lang, isLight, stdLabel, stdMap = DEFAULT_STD, height = 230 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const text = isLight ? '#64748b' : '#8798b3';
    const grid = isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(148, 163, 184, 0.08)';
    const surface = isLight ? '#ffffff' : '#0e1627';
    const single = series.length === 1;

    const domain = scaleSeries || series;
    const allX = domain.flatMap((s) => s.points.filter((p) => p.y !== null).map((p) => p.x));
    const minX = allX.length ? Math.min(...allX) : 0;
    const maxX = allX.length ? Math.max(...allX) : 1;
    const span = maxX - minX;
    const pad = span ? span * 0.01 : 3600000;
    const allY = domain.flatMap((s) => s.points.filter((p) => p.y !== null).map((p) => p.y));

    let yMin;
    let yMax;
    const step = metric === 'ph' ? 1 : 2;
    let bands;
    let lines;
    if (metric === 'ph') {
      const targetStd = stdMap[series[0].key] || DEFAULT_STD.post;
      const phLo = targetStd.ph[0];
      const phHi = targetStd.ph[1];
      yMin = Math.max(0, Math.floor(Math.min(5, phLo - 0.5, ...allY)));
      yMax = Math.min(14, Math.ceil(Math.max(9.5, phHi + 0.5, ...allY)));
      bands = [{ lo: phLo, hi: phHi, color: OK_BAND[isLight ? 'light' : 'dark'] }];
      lines = [];
    } else {
      const targetStd = stdMap[series[0].key] || DEFAULT_STD.post;
      const maxRef = targetStd.doMax !== null ? targetStd.doMax : targetStd.doMin;
      yMin = 0;
      yMax = Math.ceil((Math.max(10, maxRef + 1, ...allY) + 0.5) / 2) * 2; // ปัดขึ้นเป็นเลขคู่ ให้ tick ห่างเท่ากัน
      if (single) {
        const hi = targetStd.doMax !== null ? targetStd.doMax : yMax;
        bands = [{ lo: targetStd.doMin, hi, color: OK_BAND[isLight ? 'light' : 'dark'] }];
        lines = [];
      } else {
        bands = [];
        lines = series.map((s) => {
          const st = stdMap[s.key] || DEFAULT_STD.post;
          return { y: st.doMin, color: s.color, label: `${stdLabel} ${s.short} ≥ ${st.doMin}` };
        });
      }
    }

    const nPoints = Math.max(...series.map((s) => s.points.length), 0);
    const chart = new ChartJS(canvasRef.current.getContext('2d'), {
      type: 'line',
      data: {
        datasets: series.map((s) => ({
          label: s.label,
          data: s.points,
          borderColor: s.color,
          borderWidth: 2,
          cubicInterpolationMode: 'monotone',
          spanGaps: false,
          pointRadius: nPoints > 45 ? 0 : 3,
          pointBackgroundColor: s.color,
          pointBorderColor: surface,
          pointBorderWidth: 1.5,
          pointHoverRadius: 5,
          pointHoverBorderWidth: 2,
          pointHitRadius: 12,
          fill: single ? 'origin' : false,
          backgroundColor: (ctx) => {
            const area = ctx.chart.chartArea;
            if (!area) return 'transparent';
            const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, `${s.color}33`);
            g.addColorStop(1, `${s.color}00`);
            return g;
          },
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        interaction: { mode: 'nearestPerDataset', intersect: false },
        layout: { padding: { top: 6, right: 4 } },
        plugins: {
          legend: { display: false },
          pondGuides: { bands, lines, textColor: text, crosshairColor: isLight ? 'rgba(15,23,42,0.25)' : 'rgba(226,232,240,0.3)' },
          tooltip: {
            backgroundColor: isLight ? '#ffffff' : '#131d31',
            titleColor: isLight ? '#0f172a' : '#f1f5fb',
            bodyColor: isLight ? '#334155' : '#cbd5e1',
            borderColor: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.22)',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 10,
            boxPadding: 4,
            usePointStyle: true,
            titleFont: { family: 'IBM Plex Sans Thai', weight: '600' },
            bodyFont: { family: 'IBM Plex Sans Thai' },
            callbacks: {
              title: (items) => (items.length ? formatTooltipTitle(items[0].parsed.x, viewMode, lang) : ''),
              label: (item) => ` ${item.dataset.label}: ${item.parsed.y.toFixed(2)}${metric === 'do' ? ' mg/L' : ''}`,
              labelColor: (item) => ({ borderColor: item.dataset.borderColor, backgroundColor: item.dataset.borderColor }),
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: minX - pad,
            max: maxX + pad,
            grid: { display: false },
            border: { color: grid },
            ticks: {
              color: text,
              maxTicksLimit: 8,
              maxRotation: 0,
              font: { family: 'IBM Plex Sans Thai', size: 11 },
              callback: (v) => formatTick(v, span, viewMode, lang),
            },
          },
          y: {
            min: yMin,
            max: yMax,
            grid: { color: grid },
            border: { display: false },
            ticks: { color: text, stepSize: step, font: { family: 'IBM Plex Mono', size: 11 } },
          },
        },
      },
      plugins: [guidesPlugin],
    });
    return () => chart.destroy();
  }, [metric, series, scaleSeries, viewMode, lang, isLight, stdLabel, stdMap]);

  return (
    <div className="trend-canvas" style={{ height }}>
      <canvas ref={canvasRef} role="img" aria-label={metric === 'ph' ? 'pH' : 'DO (mg/L)'} />
    </div>
  );
}

function summarize(points, key, metric, stdMap = DEFAULT_STD) {
  const vals = points.filter((p) => p.y !== null);
  if (!vals.length) return null;
  const last = vals[vals.length - 1].y;
  const avg = vals.reduce((a, p) => a + p.y, 0) / vals.length;
  const std = stdMap[key] || DEFAULT_STD.post;
  const ok = vals.filter((p) =>
    metric === 'ph'
      ? p.y >= std.ph[0] && p.y <= std.ph[1]
      : p.y >= std.doMin && (std.doMax === null || p.y <= std.doMax)
  ).length;
  return { last, avg, pass: Math.round((ok / vals.length) * 100) };
}

export default function PondTrendChart({ afterData, beforeData, viewMode, language, theme, t }) {
  const { displayThresholds } = useApp();
  const [pond, setPond] = useState(() => localStorage.getItem('historyPond') || 'compare');
  useEffect(() => localStorage.setItem('historyPond', pond), [pond]);
  const isLight = theme === 'light';
  const palette = COLORS[isLight ? 'light' : 'dark'];

  const stdMap = useMemo(
    () => ({
      pre: {
        ph: [displayThresholds.beforePhMin, displayThresholds.beforePhMax],
        doMin: displayThresholds.beforeDoMin,
        doMax: displayThresholds.beforeDoMax,
      },
      post: {
        ph: [displayThresholds.afterPhMin, displayThresholds.afterPhMax],
        doMin: displayThresholds.afterDoMin,
        doMax: displayThresholds.afterDoMax,
      },
    }),
    [displayThresholds]
  );

  const base = useMemo(
    () => ({
      pre: { ph: toPoints(beforeData, 'chartPh'), do: toPoints(beforeData, 'chartDo') },
      post: { ph: toPoints(afterData, 'chartPh'), do: toPoints(afterData, 'chartDo') },
    }),
    [afterData, beforeData]
  );

  const isCompare = pond === 'compare';
  const keys = isCompare ? ['pre', 'post'] : [pond];
  const label = (k) => (k === 'pre' ? t('section.set2') : t('section.set1'));
  // series แยกต่อบ่อ/ค่า (memo เพื่อไม่ให้กราฟสร้างใหม่ทุกครั้งที่ re-render)
  const seriesOf = useMemo(() => {
    const mk = (k, metric) => ({ key: k, label: label(k), color: palette[k], points: base[k][metric] });
    const out = {};
    for (const k of ['pre', 'post']) out[k] = { ph: [mk(k, 'ph')], do: [mk(k, 'do')] };
    out.both = { ph: [...out.pre.ph, ...out.post.ph], do: [...out.pre.do, ...out.post.do] };
    return out;
  }, [base, isLight, language]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasData = keys.some((k) => ['ph', 'do'].some((m) => seriesOf[k][m][0].points.some((p) => p.y !== null)));
  const options = [
    { id: 'pre', label: t('section.set2') },
    { id: 'post', label: t('section.set1') },
    { id: 'compare', label: t('hist.compare') },
  ];

  const panel = (metric, series, title, unit, scaleSeries) => (
    <div className="trend-panel">
      <div className="trend-panel-head">
        <h4>
          {title} {unit && <span>{unit}</span>}
        </h4>
        <div className="trend-stats">
          {series.map((s) => {
            const sum = summarize(s.points, s.key, metric, stdMap);
            return (
              <div key={s.key} className="trend-stat">
                <i style={{ background: s.color }} />
                <span>{t('hist.latest')}</span>
                <b>{sum ? sum.last.toFixed(2) : '—'}</b>
                <span>{t('hist.avg')}</span>
                <b>{sum ? sum.avg.toFixed(2) : '—'}</b>
                <span>{t('hist.inStd')}</span>
                <b>{sum ? `${sum.pass}%` : '—'}</b>
              </div>
            );
          })}
        </div>
      </div>
      <MetricChart
        metric={metric}
        series={series}
        scaleSeries={scaleSeries}
        viewMode={viewMode}
        lang={language}
        isLight={isLight}
        stdLabel={t('hist.std')}
        stdMap={stdMap}
        height={isCompare ? 210 : 230}
      />
    </div>
  );

  const pondCharts = (k, shared) => {
    const st = stdMap[k];
    const doRangeLabel = st.doMax !== null ? `${st.doMin}–${st.doMax}` : `≥ ${st.doMin}`;
    return (
      <>
        {panel('ph', seriesOf[k].ph, 'pH', `${t('hist.std')} ${st.ph[0]}–${st.ph[1]}`, shared ? seriesOf.both.ph : undefined)}
        {panel('do', seriesOf[k].do, 'DO', `mg/L · ${t('hist.std')} ${doRangeLabel}`, shared ? seriesOf.both.do : undefined)}
      </>
    );
  };

  return (
    <div className="glass-card trend-card">
      <div className="trend-head">
        <div>
          <h3>{t('hist.trendTitle')}</h3>
          <p>{viewMode === 'monthly' ? t('hist.trendSubMonthly') : t('hist.trendSub')}</p>
        </div>
        <div className="trend-seg" role="tablist" aria-label={t('hist.trendTitle')}>
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="tab"
              aria-selected={pond === o.id}
              className={pond === o.id ? 'on' : ''}
              onClick={() => setPond(o.id)}
            >
              {o.id !== 'compare' && <i style={{ background: palette[o.id] }} />}
              {o.id === 'compare' && (
                <span className="trend-seg-pair">
                  <i style={{ background: palette.pre }} />
                  <i style={{ background: palette.post }} />
                </span>
              )}
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {!hasData ? (
        <div className="trend-empty">{t('history.empty')}</div>
      ) : isCompare ? (
        <>
        <div className="trend-legend">
          <span>
            <i className="band" />
            {t('hist.stdRange')}
          </span>
        </div>
        <div className="trend-compare">
          {keys.map((k) => (
            <section key={k} className="trend-col" style={{ '--pond': palette[k] }}>
              <div className="trend-col-head">
                <i />
                <span>{label(k)}</span>
              </div>
              {pondCharts(k, true)}
            </section>
          ))}
        </div>
        </>
      ) : (
        <>
          <div className="trend-legend">
            <span>
              <i className="line" style={{ background: palette[pond] }} />
              {label(pond)}
            </span>
            <span>
              <i className="band" />
              {t('hist.stdRange')}
            </span>
          </div>
          {pondCharts(pond, false)}
        </>
      )}
    </div>
  );
}
