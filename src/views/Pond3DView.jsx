import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Minus, RotateCcw, RefreshCw, Tag, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createPondScene } from '../three/pondScene';
import TreatmentUnitBar from '../components/TreatmentUnitBar';
import {
  getLatestDashboardSnapshot,
  formatHistoryTimestamp,
  formatRelativeTime,
  toHistoryNumber,
} from '../utils/calculations';

// key ของฉาก 3D (pre/post ตาม firmware) ↔ mode ในแอป (before/after)
const STATIONS = {
  pre: { mode: 'before', accent: 'before', std: { ph: [6, 8.5], doMin: 2 }, phKey: 'postPh', doKey: 'postDo' },
  post: { mode: 'after', accent: 'after', std: { ph: [6, 8.5], doMin: 5 }, phKey: 'ph', doKey: 'do' },
};
const ONLINE_WINDOW_MS = 30 * 60 * 1000; // ตรงกับ deriveStationStatus()
const DAY_MS = 24 * 60 * 60 * 1000;
const CARD_W = 248;

// เวลาแบบสั้นสำหรับการ์ด: วันนี้แสดงแค่เวลา วันอื่นแสดงวันที่ + เวลา
function shortTime(timestamp, lang) {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '-';
  const locale = lang === 'th' ? 'th-TH' : 'en-GB';
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return time;
  return `${d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })} ${time}`;
}

const phBad = (s) => s.ph !== null && (s.ph < s.std.ph[0] || s.ph > s.std.ph[1]);
const doBad = (s) =>
  s.do !== null &&
  (s.do < s.std.doMin || (s.std.doMax !== null && s.std.doMax !== undefined && s.do > s.std.doMax));

function buildStation(key, snapshot, historyData, devices, now, customStd) {
  const def = STATIONS[key];
  const std = customStd || def.std;
  const latest = def.mode === 'after' ? snapshot.after : snapshot.before;
  const device = (devices || []).find((d) => d.fromSupabase && !d.isTest && d.mode === def.mode) || null;

  const history = [];
  for (const r of historyData || []) {
    if (!r || r.isTestStation || r.isManual || r.mode !== def.mode) continue;
    const ts = Date.parse(r.timestamp);
    if (!Number.isFinite(ts) || now - ts > DAY_MS) continue;
    const ph = toHistoryNumber(r[def.phKey]);
    const dO = toHistoryNumber(r[def.doKey]);
    if (ph === null && dO === null) continue;
    history.push({ ts, ph, do: dO });
  }
  history.sort((a, b) => a.ts - b.ts);

  const lastTs = Date.parse(latest.latestTimestamp);
  const online = device ? device.status === 'active' : Number.isFinite(lastTs) && now - lastTs <= ONLINE_WINDOW_MS;
  const s = { key, ...def, std, ph: latest.ph, do: latest.do, timestamp: latest.latestTimestamp, device, history, online };
  if (s.ph === null && s.do === null) s.status = 'nodata';
  else if (!online) s.status = 'offline';
  else if (phBad(s) || doBad(s)) s.status = 'alert';
  else s.status = 'normal';
  return s;
}

function passRate(s) {
  const pts = s.history.filter((p) => p.ph !== null || p.do !== null);
  if (!pts.length) return null;
  const ok = pts.filter(
    (p) =>
      (p.ph === null || (p.ph >= s.std.ph[0] && p.ph <= s.std.ph[1])) &&
      (p.do === null || (p.do >= s.std.doMin && (s.std.doMax === null || s.std.doMax === undefined || p.do <= s.std.doMax)))
  ).length;
  return { ok, total: pts.length };
}

function RangeBar({ value, lo, hi, min, max }) {
  const p = (x) => Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100));
  return (
    <div className="p3d-range">
      <i style={{ left: `${p(lo)}%`, width: `${p(hi) - p(lo)}%` }} />
      <em style={{ left: `${p(value)}%` }} />
    </div>
  );
}

function StatusBadge({ status, t }) {
  const map = {
    normal: ['ok', t('p3d.normal')],
    alert: ['alert', t('p3d.outOfRange')],
    offline: ['off', t('p3d.offline')],
    nodata: ['off', t('p3d.noData')],
  };
  const [cls, label] = map[status];
  return <span className={`p3d-badge ${cls}`}>{label}</span>;
}

function Sparkline({ points, field, min, max, lo, hi, color }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement);
    const y = (v) => h - 4 - ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (h - 8);
    const now = Date.now();
    const x = (ts) => ((ts - (now - DAY_MS)) / DAY_MS) * w;
    g.fillStyle = css.getPropertyValue('--ok').trim();
    g.globalAlpha = 0.12;
    g.fillRect(0, y(hi), w, y(lo) - y(hi));
    g.globalAlpha = 1;
    const data = points.filter((p) => p[field] !== null);
    if (data.length < 2) return;
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `${color}55`);
    grad.addColorStop(1, `${color}00`);
    g.beginPath();
    data.forEach((p, i) => (i ? g.lineTo(x(p.ts), y(p[field])) : g.moveTo(x(p.ts), y(p[field]))));
    g.lineTo(x(data[data.length - 1].ts), h);
    g.lineTo(x(data[0].ts), h);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.beginPath();
    data.forEach((p, i) => (i ? g.lineTo(x(p.ts), y(p[field])) : g.moveTo(x(p.ts), y(p[field]))));
    g.strokeStyle = color;
    g.lineWidth = 1.8;
    g.stroke();
    const last = data[data.length - 1];
    g.beginPath();
    g.arc(x(last.ts), y(last[field]), 3.5, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }, [points, field, min, max, lo, hi, color]);
  return <canvas ref={ref} className="p3d-spark" />;
}

function stats(points, field) {
  const vals = points.map((p) => p[field]).filter((v) => v !== null);
  if (!vals.length) return { min: '-', avg: '-', max: '-' };
  return {
    min: Math.min(...vals).toFixed(2),
    avg: (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2),
    max: Math.max(...vals).toFixed(2),
  };
}

function NextSlot({ t }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const slot = 600000; // firmware วัดทุกช่อง 10 นาที (UTC)
  const left = slot - (Date.now() % slot);
  const m = String(Math.floor(left / 60000)).padStart(2, '0');
  const s = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
  return (
    <b>
      {m}:{s}
      <small>{t('p3d.minutes')}</small>
    </b>
  );
}

export default function Pond3DView() {
  const {
    t,
    theme,
    language,
    unitHistoryData: historyData,
    unitDevices: devices,
    setCurrentView,
    displayThresholds,
  } = useApp();
  const hostRef = useRef(null);
  const sceneRef = useRef(null);
  const cardRefs = { pre: useRef(null), post: useRef(null) };
  const lineRefs = { pre: useRef(null), post: useRef(null) };
  const gradRefs = { pre: useRef(null), post: useRef(null) };
  const tagRefs = useRef({});
  const selectedRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  // รีเฟรช "x นาทีที่แล้ว" และสถานะออนไลน์ทุก 30 วินาที
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const snapshot = useMemo(() => getLatestDashboardSnapshot(historyData, { excludeTestStations: true }), [historyData]);
  const stations = useMemo(() => {
    const preStd = {
      ph: [displayThresholds.beforePhMin, displayThresholds.beforePhMax],
      doMin: displayThresholds.beforeDoMin,
      doMax: displayThresholds.beforeDoMax,
    };
    const postStd = {
      ph: [displayThresholds.afterPhMin, displayThresholds.afterPhMax],
      doMin: displayThresholds.afterDoMin,
      doMax: displayThresholds.afterDoMax,
    };
    return {
      pre: buildStation('pre', snapshot, historyData, devices, now, preStd),
      post: buildStation('post', snapshot, historyData, devices, now, postStd),
    };
  }, [snapshot, historyData, devices, now, displayThresholds]);

  /* ---------- Scene lifecycle ---------- */
  useEffect(() => {
    const host = hostRef.current;
    const api = createPondScene(host, {
      theme,
      onSelect: (key) => setSelected(key),
      onFrame: (proj) => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        for (const key of ['pre', 'post']) {
          const card = cardRefs[key].current;
          const p = proj[key];
          if (!card || !p) continue;
          const ch = card.offsetHeight;
          const rightLimit = w - CARD_W - (selectedRef.current ? 400 : 20);
          const cx = Math.max(20, Math.min(rightLimit, p.x - CARD_W / 2));
          const cy = Math.max(108, Math.min(h - ch - 80, p.y - 110 - ch));
          card.style.transform = `translate(${cx}px, ${cy}px)`;
          card.style.opacity = p.visible ? 1 : 0;
          // เส้นตรงแนวตั้งจากยอดเสาเซนเซอร์ขึ้นไปชนขอบล่างการ์ด จางลงทางปลายด้านเสา
          const lx = Math.round(p.x) + 0.5;
          const line = lineRefs[key].current;
          const grad = gradRefs[key].current;
          if (line && grad) {
            line.setAttribute('d', `M${lx},${p.y} L${lx},${cy + ch}`);
            line.style.opacity = p.visible ? 1 : 0;
            grad.setAttribute('x1', lx);
            grad.setAttribute('x2', lx);
            grad.setAttribute('y1', p.y);
            grad.setAttribute('y2', cy + ch);
          }
        }
        for (const [k, el] of Object.entries(tagRefs.current)) {
          const p = proj[k];
          if (!el || !p) continue;
          el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
          el.style.opacity = p.visible ? 1 : 0;
        }
      },
    });
    sceneRef.current = api;
    if (import.meta.env.DEV) window.__pond3d = api; // debug มุมกล้อง
    return () => {
      api.dispose();
      sceneRef.current = null;
    };
    // สร้างฉากครั้งเดียว ค่าที่เปลี่ยนส่งผ่าน effect ด้านล่าง
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => sceneRef.current?.setTheme(theme), [theme]);
  useEffect(() => {
    sceneRef.current?.setStatus('pre', stations.pre.status);
    sceneRef.current?.setStatus('post', stations.post.status);
  }, [stations.pre.status, stations.post.status]);
  useEffect(() => {
    selectedRef.current = selected;
    sceneRef.current?.focus(selected);
    if (selected) setAutoRotate(false);
  }, [selected]);
  useEffect(() => sceneRef.current?.setAutoRotate(autoRotate), [autoRotate]);

  /* ---------- KPIs ---------- */
  const all = [stations.pre, stations.post];
  const onlineCount = all.filter((s) => s.online).length;
  const sys = all.some((s) => s.status === 'offline' || s.status === 'nodata')
    ? ['var(--text-muted)', t('p3d.sysOffline')]
    : all.some((s) => s.status === 'alert')
      ? ['var(--danger)', t('p3d.sysAlert')]
      : ['var(--ok)', t('p3d.normal')];
  const rates = all.map(passRate).filter(Boolean);
  const passPct = rates.length
    ? Math.round((rates.reduce((a, r) => a + r.ok, 0) / rates.reduce((a, r) => a + r.total, 0)) * 100)
    : null;

  const stageLabel = (key) => (key === 'pre' ? t('section.set2') : t('section.set1'));
  const stageName = (key) => (key === 'pre' ? t('p3d.prePond') : t('p3d.postPond'));
  const cabTag = (s) => (
    <>
      <span className="dot" style={{ color: s.online ? 'var(--ok)' : 'var(--danger)' }} />
      {t('p3d.cabinet')}
      <small>ESP32 · M200 · {s.online ? t('p3d.online') : t('p3d.noSignal')}</small>
    </>
  );

  const sel = selected ? stations[selected] : null;
  const accentHex = (s) => getComputedStyle(document.documentElement).getPropertyValue(`--${s.accent}`).trim() || '#38bdf8';

  return (
    <div id="pond3d-view" className="page-section active">
      <div className="page-header">
        <div>
          <h1>{t('p3d.title')}</h1>
          <p>{t('p3d.subtitle')}</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-ghost" onClick={() => setCurrentView('dashboard')}>
            <ArrowLeft size={15} />
            <span>{t('p3d.back')}</span>
          </button>
        </div>
      </div>

      <TreatmentUnitBar compact />

      <div className="p3d-stage">
        <div ref={hostRef} className="p3d-canvas" />

        <svg className="p3d-leaders" style={{ display: showLabels ? '' : 'none' }}>
          <defs>
            {['pre', 'post'].map((key) => (
              <linearGradient key={key} id={`p3d-lead-${key}`} ref={gradRefs[key]} gradientUnits="userSpaceOnUse">
                <stop offset="0" style={{ stopColor: 'var(--p3d-line)', stopOpacity: 0 }} />
                <stop offset="0.6" style={{ stopColor: 'var(--p3d-line)', stopOpacity: 1 }} />
                <stop offset="1" style={{ stopColor: 'var(--p3d-line)', stopOpacity: 1 }} />
              </linearGradient>
            ))}
          </defs>
          {['pre', 'post'].map((key) => (
            <path key={key} ref={lineRefs[key]} fill="none" stroke={`url(#p3d-lead-${key})`} strokeWidth="1" />
          ))}
        </svg>

        <div className="p3d-labels" style={{ display: showLabels ? '' : 'none' }}>
          {['pre', 'post'].map((key) => {
            const s = stations[key];
            const dim = s.status === 'offline' || s.status === 'nodata';
            return (
              <div
                key={key}
                ref={cardRefs[key]}
                className={`p3d-card p3d-glass${s.status === 'alert' ? ' alert' : ''}${dim ? ' dim' : ''}${selected === key ? ' selected' : ''}`}
                style={{ '--accent': `var(--${s.accent})` }}
                onClick={() => setSelected(key)}
              >
                <div className="p3d-card-head">
                  <span className={`section-tag ${s.mode}`}>{stageLabel(key)}</span>
                  <StatusBadge status={s.status} t={t} />
                </div>
                <div className="p3d-metrics">
                  <div className={`p3d-metric${phBad(s) && !dim ? ' bad' : ''}`}>
                    <label>
                      pH <span>{s.std.ph[0]}–{s.std.ph[1]}</span>
                    </label>
                    <div className="p3d-val">{s.ph === null ? '—' : s.ph.toFixed(2)}</div>
                    {s.ph !== null && <RangeBar value={s.ph} lo={s.std.ph[0]} hi={s.std.ph[1]} min={0} max={14} />}
                  </div>
                  <div className={`p3d-metric${doBad(s) && !dim ? ' bad' : ''}`}>
                    <label>
                      DO <span>{s.std.doMax !== null && s.std.doMax !== undefined ? `${s.std.doMin}–${s.std.doMax}` : `≥ ${s.std.doMin}`}</span>
                    </label>
                    <div className="p3d-val">
                      {s.do === null ? '—' : s.do.toFixed(2)}
                      <small>mg/L</small>
                    </div>
                    {s.do !== null && (
                      <RangeBar
                        value={s.do}
                        lo={s.std.doMin}
                        hi={s.std.doMax !== null && s.std.doMax !== undefined ? s.std.doMax : 20}
                        min={0}
                        max={20}
                      />
                    )}
                  </div>
                </div>
                <div className="p3d-card-foot">
                  {s.timestamp ? (
                    <>
                      <span>
                        {t('p3d.updated')} <b>{shortTime(s.timestamp, language)}</b>
                      </span>
                      <span>{formatRelativeTime(s.timestamp, language)}</span>
                    </>
                  ) : (
                    <span>{t('p3d.noData')}</span>
                  )}
                </div>
              </div>
            );
          })}

          <div className="p3d-tag p3d-glass" ref={(el) => (tagRefs.current.preCabinet = el)}>{cabTag(stations.pre)}</div>
          <div className="p3d-tag p3d-glass" ref={(el) => (tagRefs.current.postCabinet = el)}>{cabTag(stations.post)}</div>
          <div className="p3d-tag p3d-glass" ref={(el) => (tagRefs.current.aeration = el)}>
            <span className="dot" style={{ color: 'var(--ok)' }} />
            {t('p3d.treatment')}
            <small>{t('p3d.aeration')}</small>
          </div>
          <div className="p3d-tag p3d-glass" ref={(el) => (tagRefs.current.inlet = el)}>
            <small>{t('p3d.inlet')}</small>
          </div>
          <div className="p3d-tag p3d-glass" ref={(el) => (tagRefs.current.outlet = el)}>
            <small>{t('p3d.outlet')}</small>
          </div>
        </div>

        <div className="p3d-kpis">
          <div className="p3d-kpi p3d-glass">
            <span>{t('p3d.systemStatus')}</span>
            <b className="state">
              <span className="dot" style={{ color: sys[0] }} />
              {sys[1]}
            </b>
          </div>
          <div className="p3d-kpi p3d-glass">
            <span>{t('p3d.devicesOnline')}</span>
            <b>
              {onlineCount}
              <small>/ 2 {t('p3d.stations')}</small>
            </b>
          </div>
          <div className="p3d-kpi p3d-glass">
            <span>{t('p3d.passRate')}</span>
            <b>
              {passPct === null ? '-' : passPct}
              <small>%</small>
            </b>
          </div>
          <div className="p3d-kpi p3d-glass">
            <span>{t('p3d.nextReading')}</span>
            <NextSlot t={t} />
          </div>
        </div>

        <div className="p3d-legend p3d-glass">
          <span><i style={{ background: 'var(--before)' }} />{t('p3d.legendIn')}</span>
          <span><i style={{ background: 'var(--after)' }} />{t('p3d.legendOut')}</span>
          <span><i style={{ background: 'var(--ok)' }} />{t('p3d.legendStd')}</span>
        </div>

        <div className={`p3d-viewctl p3d-glass${selected ? ' shift' : ''}`}>
          <button type="button" title={t('p3d.zoomIn')} onClick={() => sceneRef.current?.zoom(0.8)}><Plus size={18} /></button>
          <button type="button" title={t('p3d.zoomOut')} onClick={() => sceneRef.current?.zoom(1.25)}><Minus size={18} /></button>
          <button type="button" title={t('p3d.resetView')} onClick={() => (selected ? setSelected(null) : sceneRef.current?.resetView())}><RotateCcw size={18} /></button>
          <button type="button" title={t('p3d.autoRotate')} className={autoRotate ? 'on' : ''} onClick={() => setAutoRotate((v) => !v)}><RefreshCw size={18} /></button>
          <button type="button" title={t('p3d.labels')} className={showLabels ? 'on' : ''} onClick={() => setShowLabels((v) => !v)}><Tag size={18} /></button>
        </div>

        <aside className={`p3d-panel p3d-glass${sel ? ' open' : ''}`}>
          {sel && (() => {
            const color = accentHex(sel);
            const sp = stats(sel.history, 'ph');
            const sd = stats(sel.history, 'do');
            const lastSeen = sel.device?.lastSeen || sel.timestamp;
            return (
              <>
                <div className="p3d-panel-head">
                  <span className={`section-tag ${sel.mode}`}>{stageLabel(sel.key)}</span>
                  <StatusBadge status={sel.status} t={t} />
                  <button type="button" className="p3d-icon-btn" title={t('p3d.close')} onClick={() => setSelected(null)}>
                    <X size={16} />
                  </button>
                </div>
                <h2>{stageName(sel.key)}</h2>
                <div className="p3d-sub">
                  {sel.key === 'pre' ? t('section.hintBefore') : t('section.hintAfter')}
                  {sel.device ? ` · ${sel.device.name}` : ''}
                </div>

                <div className="p3d-section">
                  <h4>{t('p3d.last24h')} <span>{t('p3d.every10min')}</span></h4>
                  <div className="p3d-chart">
                    <div className="lbl"><span>pH · {t('p3d.standard')} {sel.std.ph[0]}–{sel.std.ph[1]}</span><b>{sel.ph === null ? '—' : sel.ph.toFixed(2)}</b></div>
                    <Sparkline points={sel.history} field="ph" min={4} max={10} lo={sel.std.ph[0]} hi={sel.std.ph[1]} color={color} />
                  </div>
                  <div className="p3d-chart">
                    <div className="lbl">
                      <span>
                        DO (mg/L) · {t('p3d.standard')}{' '}
                        {sel.std.doMax !== null && sel.std.doMax !== undefined ? `${sel.std.doMin}–${sel.std.doMax}` : `≥ ${sel.std.doMin}`}
                      </span>
                      <b>{sel.do === null ? '—' : sel.do.toFixed(2)}</b>
                    </div>
                    <Sparkline
                      points={sel.history}
                      field="do"
                      min={0}
                      max={Math.max(12, sel.std.doMax || 0)}
                      lo={sel.std.doMin}
                      hi={sel.std.doMax !== null && sel.std.doMax !== undefined ? sel.std.doMax : Math.max(12, sel.std.doMax || 0)}
                      color={color}
                    />
                  </div>
                  {sel.history.length < 2 && <div className="p3d-empty">{t('p3d.notEnoughData')}</div>}
                </div>

                {[['pH', sp], ['DO', sd]].map(([name, st]) => (
                  <div className="p3d-section" key={name}>
                    <h4>{t('p3d.summary')} {name} <span>24 {t('p3d.hours')}</span></h4>
                    <div className="p3d-stats">
                      <div><span>{t('p3d.min')}</span><b>{st.min}</b></div>
                      <div><span>{t('p3d.avg')}</span><b>{st.avg}</b></div>
                      <div><span>{t('p3d.max')}</span><b>{st.max}</b></div>
                    </div>
                  </div>
                ))}

                <div className="p3d-section">
                  <h4>{t('p3d.device')}</h4>
                  <div className="p3d-rows">
                    <div><span>{t('p3d.status')}</span><b style={{ color: sel.online ? 'var(--ok)' : 'var(--danger)' }}>{sel.online ? t('p3d.online') : t('p3d.noSignal')}</b></div>
                    <div><span>{t('p3d.lastSeen')}</span><b>{lastSeen ? `${formatHistoryTimestamp(lastSeen, language)}` : '-'}</b></div>
                    <div><span>{t('p3d.firmware')}</span><b>{sel.device?.firmwareVersion || '-'}</b></div>
                    <div><span>{t('p3d.deviceCode')}</span><b>{sel.device?.deviceCode || '-'}</b></div>
                    <div><span>{t('p3d.receiver')}</span><b>pH 0x44 · DO 0x45</b></div>
                    <div><span>{t('p3d.transmitter')}</span><b>Mettler Toledo M200</b></div>
                  </div>
                </div>

                <div className="p3d-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setCurrentView('history')}>{t('p3d.viewHistory')}</button>
                  <button type="button" className="btn btn-primary" onClick={() => setCurrentView('dashboard')}>{t('p3d.openDashboard')}</button>
                </div>
              </>
            );
          })()}
        </aside>
      </div>
    </div>
  );
}
