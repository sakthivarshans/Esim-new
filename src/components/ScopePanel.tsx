import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Crosshair, Maximize2, Pause, Play, Trash2 } from 'lucide-react';
import { SCOPE_CHANNEL_COLORS } from '../solver/partsCatalog';
import { computeFFT, computeMeasurements } from '../solver/scopeMath';
import type { ProbeTarget, ScopeChannelId, SimEvent } from '../solver/types';
import { formatSI } from '../solver/units';

export interface ScopeBufferData {
  times: number[];
  ch: [number[], number[], number[], number[]];
}

interface ScopePanelProps {
  bufferRef: React.MutableRefObject<ScopeBufferData>;
  sampleRevision: number;
  probeTargets: ProbeTarget[];
  events: SimEvent[];
  isRunning: boolean;
  onClearScope: () => void;
}

const TIME_DIV_OPTIONS = [
  { label: '50 µs', sec: 50e-6 },
  { label: '100 µs', sec: 100e-6 },
  { label: '200 µs', sec: 200e-6 },
  { label: '500 µs', sec: 500e-6 },
  { label: '1 ms', sec: 1e-3 },
  { label: '2 ms', sec: 2e-3 },
  { label: '5 ms', sec: 5e-3 },
  { label: '10 ms', sec: 10e-3 },
  { label: '20 ms', sec: 20e-3 },
  { label: '50 ms', sec: 50e-3 },
  { label: '100 ms', sec: 100e-3 },
  { label: '200 ms', sec: 200e-3 },
  { label: '500 ms', sec: 500e-3 },
];

const VOLT_DIV_OPTIONS = [
  { label: '50 mV', volts: 0.05 },
  { label: '100 mV', volts: 0.1 },
  { label: '200 mV', volts: 0.2 },
  { label: '500 mV', volts: 0.5 },
  { label: '1 V', volts: 1 },
  { label: '2 V', volts: 2 },
  { label: '5 V', volts: 5 },
  { label: '10 V', volts: 10 },
];

type TriggerMode = 'auto' | 'normal' | 'single';
type TriggerEdge = 'rising' | 'falling';
type AnalysisTab = 'none' | 'measure' | 'fft';

export const ScopePanel: React.FC<ScopePanelProps> = ({
  bufferRef,
  sampleRevision,
  probeTargets,
  events,
  onClearScope,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const decimScratchRef = useRef<{
    capacity: number;
    colMin: Float64Array;
    colMax: Float64Array;
    colCount: Int32Array;
    colLastY: Float64Array;
    colFirstY: Float64Array;
  } | null>(null);

  const [enabledCh, setEnabledCh] = useState<Record<ScopeChannelId, boolean>>({
    1: true,
    2: true,
    3: true,
    4: true,
  });

  const [timeDivSec, setTimeDivSec] = useState(2e-3); // 2 ms/div -> 20 ms full screen
  const [voltDiv, setVoltDiv] = useState(2); // 2 V/div -> +-8 V
  const [vOffset, setVOffset] = useState(0); // center voltage

  const [trigMode, setTrigMode] = useState<TriggerMode>('auto');
  const [trigCh, setTrigCh] = useState<ScopeChannelId>(1);
  const [trigEdge, setTrigEdge] = useState<TriggerEdge>('rising');
  const [trigLevel, setTrigLevel] = useState(1.5);
  const [singleCapturedWindow, setSingleCapturedWindow] = useState<{
    tStart: number;
    tEnd: number;
  } | null>(null);

  const [hold, setHold] = useState(false);
  const [frozenData, setFrozenData] = useState<ScopeBufferData | null>(null);

  const [cursorsOn, setCursorsOn] = useState(false);
  const [t1Frac, setT1Frac] = useState(0.25);
  const [t2Frac, setT2Frac] = useState(0.65);
  const [v1Frac, setV1Frac] = useState(0.25);
  const [v2Frac, setV2Frac] = useState(0.75);
  const [dragCursor, setDragCursor] = useState<'t1' | 't2' | 'v1' | 'v2' | null>(null);

  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>('none');
  const [measureCh, setMeasureCh] = useState<ScopeChannelId>(1);

  const probeByCh = useMemo(() => {
    const m = new Map<ScopeChannelId, ProbeTarget>();
    for (const p of probeTargets) m.set(p.channel, p);
    return m;
  }, [probeTargets]);

  // Select first probed channel for measurements automatically if CH1 unassigned
  useEffect(() => {
    if (!probeByCh.has(measureCh) && probeTargets.length > 0) {
      setMeasureCh(probeTargets[0].channel);
    }
  }, [probeTargets, probeByCh, measureCh]);

  const activeData = hold && frozenData ? frozenData : bufferRef.current;

  const toggleHold = () => {
    if (!hold) {
      const buf = bufferRef.current;
      setFrozenData({
        times: buf.times.slice(),
        ch: [buf.ch[0].slice(), buf.ch[1].slice(), buf.ch[2].slice(), buf.ch[3].slice()],
      });
      setHold(true);
    } else {
      setFrozenData(null);
      setHold(false);
    }
  };

  // Compute view time window [tStart, tEnd] using trigger alignment
  const viewWindow = useMemo(() => {
    const span = timeDivSec * 10;
    const times = activeData.times;
    if (times.length === 0) {
      return { tStart: 0, tEnd: span, triggered: false, trigTime: null as number | null };
    }

    if (trigMode === 'single' && singleCapturedWindow) {
      return {
        tStart: singleCapturedWindow.tStart,
        tEnd: singleCapturedWindow.tEnd,
        triggered: true,
        trigTime: singleCapturedWindow.tStart + span * 0.2,
      };
    }

    const latestT = times[times.length - 1];
    const trigArr = activeData.ch[trigCh - 1];
    const searchMinT = Math.max(times[0], latestT - span * 2.2);

    let foundTrigT: number | null = null;
    // Search backwards for most recent trigger crossing that still has post-trigger data or fits cleanly
    for (let i = times.length - 1; i >= 1; i--) {
      const t2 = times[i];
      if (t2 < searchMinT) break;
      const t1 = times[i - 1];
      const v1 = trigArr[i - 1];
      const v2 = trigArr[i];
      if (!Number.isFinite(v1) || !Number.isFinite(v2)) continue;

      const crossed =
        trigEdge === 'rising'
          ? v1 < trigLevel && v2 >= trigLevel
          : v1 > trigLevel && v2 <= trigLevel;
      if (crossed) {
        const frac = Math.abs(v2 - v1) > 1e-12 ? (trigLevel - v1) / (v2 - v1) : 0.5;
        const candT = t1 + frac * (t2 - t1);
        if (latestT - candT >= span * 0.1 || trigMode === 'single') {
          foundTrigT = candT;
          break;
        }
      }
    }

    if (foundTrigT !== null) {
      // Align trigger at 20% (2nd division) from left
      const tStart = foundTrigT - span * 0.2;
      const tEnd = tStart + span;
      return { tStart, tEnd, triggered: true, trigTime: foundTrigT };
    }

    if (trigMode === 'normal' || trigMode === 'single') {
      return {
        tStart: Math.max(0, latestT - span),
        tEnd: Math.max(span, latestT),
        triggered: false,
        trigTime: null,
      };
    }

    // Auto rolling fallback
    const tEnd = Math.max(span, latestT);
    const tStart = tEnd - span;
    return { tStart, tEnd, triggered: false, trigTime: null };
  }, [activeData, timeDivSec, trigMode, trigCh, trigEdge, trigLevel, singleCapturedWindow, sampleRevision]);

  // Latch single-shot trigger window once captured
  useEffect(() => {
    if (
      trigMode === 'single' &&
      !singleCapturedWindow &&
      viewWindow.triggered &&
      activeData.times.length > 0
    ) {
      const latestT = activeData.times[activeData.times.length - 1];
      if (latestT >= viewWindow.tEnd - timeDivSec * 0.5) {
        setSingleCapturedWindow({ tStart: viewWindow.tStart, tEnd: viewWindow.tEnd });
      }
    }
  }, [trigMode, singleCapturedWindow, viewWindow, activeData, timeDivSec]);

  const handleAutoScale = () => {
    const times = activeData.times;
    if (times.length < 2) return;
    let minV = Infinity;
    let maxV = -Infinity;
    const tStart = viewWindow.tStart;
    const tEnd = viewWindow.tEnd;

    for (const ch of [1, 2, 3, 4] as ScopeChannelId[]) {
      if (!enabledCh[ch] || !probeByCh.has(ch)) continue;
      const arr = activeData.ch[ch - 1];
      for (let i = 0; i < times.length; i++) {
        if (times[i] < tStart || times[i] > tEnd) continue;
        const v = arr[i];
        if (Number.isFinite(v)) {
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      }
    }
    if (!Number.isFinite(minV) || !Number.isFinite(maxV)) return;

    const spanV = Math.max(0.1, maxV - minV);
    const center = (minV + maxV) / 2;
    const neededPerDiv = (spanV * 1.25) / 8;
    const chosen =
      VOLT_DIV_OPTIONS.find((o) => o.volts >= neededPerDiv) ??
      VOLT_DIV_OPTIONS[VOLT_DIV_OPTIONS.length - 1];
    setVoltDiv(chosen.volts);
    // Snap center to 0 if signal straddles 0 comfortably
    if (Math.abs(center) < chosen.volts * 0.5) setVOffset(0);
    else setVOffset(Math.round(center * 10) / 10);
  };

  // Draw main oscilloscope canvas with min/max envelope decimation + failure event marks + cursors
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const cssW = Math.max(240, Math.floor(rect.width));
    const cssH = Math.max(120, Math.floor(rect.height));

    if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cssW, cssH);

    // Plot area padding
    const padL = 44;
    const padR = 14;
    const padT = 10;
    const padB = 20;
    const plotW = Math.max(60, cssW - padL - padR);
    const plotH = Math.max(60, cssH - padT - padB);

    const { tStart, tEnd } = viewWindow;
    const tSpan = Math.max(1e-9, tEnd - tStart);
    const vMin = vOffset - voltDiv * 4;
    const vMax = vOffset + voltDiv * 4;
    const vSpan = vMax - vMin;

    const tToX = (t: number) => padL + ((t - tStart) / tSpan) * plotW;
    const vToY = (v: number) => padT + ((vMax - v) / vSpan) * plotH;

    // 10x8 graticule grid
    ctx.strokeStyle = '#ECE8F7';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const x = Math.round(padL + (i / 10) * plotW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
    }
    for (let j = 0; j <= 8; j++) {
      const y = Math.round(padT + (j / 8) * plotH) + 0.5;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }

    // 0 V ground line
    if (0 >= vMin && 0 <= vMax) {
      const y0 = Math.round(vToY(0)) + 0.5;
      ctx.strokeStyle = '#C7BEE2';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padL, y0);
      ctx.lineTo(padL + plotW, y0);
      ctx.stroke();
    }

    // Y-axis tick labels
    ctx.fillStyle = '#6E6A85';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let j = 0; j <= 8; j += 2) {
      const val = vMax - (j / 8) * vSpan;
      const y = padT + (j / 8) * plotH;
      ctx.fillText(val.toFixed(voltDiv < 0.2 ? 2 : 1) + 'V', padL - 5, y);
    }

    // X-axis tick labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i <= 10; i += 2) {
      const t = tStart + (i / 10) * tSpan;
      const x = padL + (i / 10) * plotW;
      ctx.fillText(formatSI(t, 's'), x, padT + plotH + 4);
    }

    // Clip waveforms to plot box
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // Trigger level dashed line
    if (trigLevel >= vMin && trigLevel <= vMax) {
      const ty = Math.round(vToY(trigLevel)) + 0.5;
      ctx.strokeStyle = SCOPE_CHANNEL_COLORS[trigCh];
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(padL, ty);
      ctx.lineTo(padL + plotW, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Trigger time marker
    if (viewWindow.trigTime !== null) {
      const tx = tToX(viewWindow.trigTime);
      ctx.fillStyle = SCOPE_CHANNEL_COLORS[trigCh];
      ctx.beginPath();
      ctx.moveTo(tx, padT);
      ctx.lineTo(tx - 4, padT + 7);
      ctx.lineTo(tx + 4, padT + 7);
      ctx.closePath();
      ctx.fill();
    }

    // Render 4 channels with Min/Max pixel-column decimation
    const times = activeData.times;
    if (times.length >= 2) {
      // Binary search first index >= tStart
      let lo = 0;
      let hi = times.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (times[mid] < tStart) lo = mid + 1;
        else hi = mid;
      }
      const startIdx = Math.max(0, lo - 1);

      for (const ch of [1, 2, 3, 4] as ScopeChannelId[]) {
        if (!enabledCh[ch]) continue;
        const arr = activeData.ch[ch - 1];
        const color = SCOPE_CHANNEL_COLORS[ch];

        // Pixel-bucket decimation using reusable scratch TypedArrays
        const pixCols = Math.ceil(plotW);
        if (!decimScratchRef.current || decimScratchRef.current.capacity < pixCols) {
          const cap = Math.max(pixCols, 1024);
          decimScratchRef.current = {
            capacity: cap,
            colMin: new Float64Array(cap),
            colMax: new Float64Array(cap),
            colCount: new Int32Array(cap),
            colLastY: new Float64Array(cap),
            colFirstY: new Float64Array(cap),
          };
        }
        const { colMin, colMax, colCount, colLastY, colFirstY } = decimScratchRef.current;
        for (let k = 0; k < pixCols; k++) {
          colMin[k] = Infinity;
          colMax[k] = -Infinity;
          colCount[k] = 0;
        }

        let visiblePts = 0;
        for (let i = startIdx; i < times.length; i++) {
          const t = times[i];
          if (t > tEnd && visiblePts > 0) break;
          const v = arr[i];
          if (!Number.isFinite(v)) continue;
          visiblePts++;
          const px = Math.min(pixCols - 1, Math.max(0, Math.floor(((t - tStart) / tSpan) * plotW)));
          const y = vToY(v);
          if (colCount[px] === 0) colFirstY[px] = y;
          colLastY[px] = y;
          if (y < colMin[px]) colMin[px] = y;
          if (y > colMax[px]) colMax[px] = y;
          colCount[px]++;
        }

        if (visiblePts === 0) continue;

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();

        if (visiblePts <= pixCols * 1.5) {
          // Direct polyline
          let started = false;
          for (let i = startIdx; i < times.length; i++) {
            const t = times[i];
            const v = arr[i];
            if (!Number.isFinite(v)) {
              started = false;
              continue;
            }
            const x = tToX(t);
            const y = vToY(v);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
            if (t > tEnd) break;
          }
        } else {
          // Envelope decimation (zero aliasing)
          let prevCol = -1;
          for (let px = 0; px < pixCols; px++) {
            if (colCount[px] === 0) continue;
            const x = padL + px + 0.5;
            if (prevCol >= 0) {
              ctx.lineTo(x, colFirstY[px]);
            } else {
              ctx.moveTo(x, colFirstY[px]);
            }
            if (colCount[px] > 1 && Math.abs(colMax[px] - colMin[px]) > 0.5) {
              ctx.moveTo(x, colMin[px]);
              ctx.lineTo(x, colMax[px]);
            }
            ctx.moveTo(x, colLastY[px]);
            prevCol = px;
          }
        }
        ctx.stroke();
      }
    }

    // Failure Event Marks directly on the Scope canvas!
    for (const evt of events) {
      if (evt.severity !== 'error') continue;
      const tEvt = evt.simTimeMs / 1000;
      if (tEvt < tStart || tEvt > tEnd) continue;
      const ex = tToX(tEvt);
      ctx.strokeStyle = '#E5484D';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(ex, padT);
      ctx.lineTo(ex, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      const tag = `✖ ${evt.componentRef ?? 'FAIL'}`;
      ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
      const tw = ctx.measureText(tag).width + 8;
      const bx = Math.min(padL + plotW - tw - 2, Math.max(padL + 2, ex - tw / 2));
      ctx.fillStyle = '#FDF2F2';
      ctx.strokeStyle = '#E5484D';
      ctx.lineWidth = 1;
      ctx.fillRect(bx, padT + 4, tw, 15);
      ctx.strokeRect(bx, padT + 4, tw, 15);
      ctx.fillStyle = '#E5484D';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + tw / 2, padT + 11.5);
    }

    // Draggable T1/T2 and V1/V2 Cursors
    if (cursorsOn) {
      const x1 = padL + t1Frac * plotW;
      const x2 = padL + t2Frac * plotW;
      const y1 = padT + v1Frac * plotH;
      const y2 = padT + v2Frac * plotH;

      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#6C3BE8';
      ctx.beginPath();
      ctx.moveTo(x1, padT);
      ctx.lineTo(x1, padT + plotH);
      ctx.moveTo(x2, padT);
      ctx.lineTo(x2, padT + plotH);
      ctx.stroke();

      ctx.strokeStyle = '#D97706';
      ctx.beginPath();
      ctx.moveTo(padL, y1);
      ctx.lineTo(padL + plotW, y1);
      ctx.moveTo(padL, y2);
      ctx.lineTo(padL + plotW, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#6C3BE8';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('T1', x1 + 3, padT + 3);
      ctx.fillText('T2', x2 + 3, padT + 3);
      ctx.fillStyle = '#B57B0A';
      ctx.fillText('V1', padL + 4, y1 + 2);
      ctx.fillText('V2', padL + 4, y2 + 2);
    }

    ctx.restore();

    // Plot border
    ctx.strokeStyle = '#E4E0F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL + 0.5, padT + 0.5, plotW, plotH);

    ctx.restore();
  }, [
    activeData,
    sampleRevision,
    viewWindow,
    voltDiv,
    vOffset,
    enabledCh,
    trigCh,
    trigLevel,
    events,
    cursorsOn,
    t1Frac,
    t2Frac,
    v1Frac,
    v2Frac,
  ]);

  // Cursor dragging on main canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!cursorsOn || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const padL = 44;
    const padR = 14;
    const padT = 10;
    const padB = 20;
    const plotW = Math.max(60, rect.width - padL - padR);
    const plotH = Math.max(60, rect.height - padT - padB);
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const x1 = padL + t1Frac * plotW;
    const x2 = padL + t2Frac * plotW;
    const y1 = padT + v1Frac * plotH;
    const y2 = padT + v2Frac * plotH;

    const dists: { id: 't1' | 't2' | 'v1' | 'v2'; d: number }[] = [
      { id: 't1', d: Math.abs(px - x1) },
      { id: 't2', d: Math.abs(px - x2) },
      { id: 'v1', d: Math.abs(py - y1) },
      { id: 'v2', d: Math.abs(py - y2) },
    ];
    dists.sort((a, b) => a.d - b.d);
    if (dists[0].d <= 14) {
      setDragCursor(dists[0].id);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragCursor || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const padL = 44;
    const padR = 14;
    const padT = 10;
    const padB = 20;
    const plotW = Math.max(60, rect.width - padL - padR);
    const plotH = Math.max(60, rect.height - padT - padB);
    const fx = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / plotW));
    const fy = Math.max(0, Math.min(1, (e.clientY - rect.top - padT) / plotH));
    if (dragCursor === 't1') setT1Frac(fx);
    else if (dragCursor === 't2') setT2Frac(fx);
    else if (dragCursor === 'v1') setV1Frac(fy);
    else if (dragCursor === 'v2') setV2Frac(fy);
  };

  const handleCanvasPointerUp = () => {
    setDragCursor(null);
  };

  // Measurements & FFT computations
  const measResult = useMemo(() => {
    if (analysisTab !== 'measure') return null;
    return computeMeasurements(
      activeData.times,
      activeData.ch[measureCh - 1],
      viewWindow.tStart,
      viewWindow.tEnd
    );
  }, [analysisTab, activeData, measureCh, viewWindow, sampleRevision]);

  const fftResult = useMemo(() => {
    if (analysisTab !== 'fft') return null;
    return computeFFT(
      activeData.times,
      activeData.ch[measureCh - 1],
      viewWindow.tStart,
      viewWindow.tEnd,
      512
    );
  }, [analysisTab, activeData, measureCh, viewWindow, sampleRevision]);

  // Draw FFT spectrum canvas
  useEffect(() => {
    if (analysisTab !== 'fft' || !fftCanvasRef.current) return;
    const canvas = fftCanvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    const cssW = 240;
    const cssH = 112;
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cssW, cssH);

    if (!fftResult) {
      ctx.fillStyle = '#6E6A85';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText('Need ≥ 8 samples in window', 12, 54);
      ctx.restore();
      return;
    }

    const padL = 28;
    const padR = 8;
    const padT = 10;
    const padB = 18;
    const w = cssW - padL - padR;
    const h = cssH - padT - padB;

    const maxBin = Math.min(fftResult.freqsHz.length, 128);
    const maxMag = Math.max(0.05, fftResult.peakMagV * 1.15);

    ctx.strokeStyle = '#ECE8F7';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL + 0.5, padT + 0.5, w, h);

    ctx.fillStyle = SCOPE_CHANNEL_COLORS[measureCh];
    const barW = Math.max(1.5, w / maxBin);
    for (let k = 1; k < maxBin; k++) {
      const mag = fftResult.magnitudesV[k];
      const bh = Math.min(h, (mag / maxMag) * h);
      const x = padL + (k / maxBin) * w;
      ctx.fillRect(x, padT + h - bh, barW, bh);
    }

    ctx.fillStyle = '#6E6A85';
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillText('0', padL, padT + h + 11);
    const fMaxDisp = fftResult.freqsHz[maxBin - 1] ?? 0;
    ctx.textAlign = 'right';
    ctx.fillText(formatSI(fMaxDisp, 'Hz'), padL + w, padT + h + 11);
    ctx.textAlign = 'left';
    ctx.fillText(maxMag.toFixed(1) + 'V', 2, padT + 8);
    ctx.restore();
  }, [analysisTab, fftResult, measureCh]);

  // Cursor delta numbers
  const tSpan = viewWindow.tEnd - viewWindow.tStart;
  const cursorT1 = viewWindow.tStart + t1Frac * tSpan;
  const cursorT2 = viewWindow.tStart + t2Frac * tSpan;
  const dtCursor = Math.abs(cursorT2 - cursorT1);
  const vMax = vOffset + voltDiv * 4;
  const vSpan = voltDiv * 8;
  const cursorV1 = vMax - v1Frac * vSpan;
  const cursorV2 = vMax - v2Frac * vSpan;
  const dvCursor = Math.abs(cursorV2 - cursorV1);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      {/* Scope Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0F0] bg-[#F6F5FB]/60 px-3 py-1.5 text-[11px]">
        {/* Channels */}
        <div className="flex items-center gap-1">
          {([1, 2, 3, 4] as ScopeChannelId[]).map((ch) => {
            const p = probeByCh.get(ch);
            const on = enabledCh[ch];
            const color = SCOPE_CHANNEL_COLORS[ch];
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setEnabledCh((prev) => ({ ...prev, [ch]: !prev[ch] }))}
                className={`flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-semibold transition-colors ${
                  on ? 'bg-white' : 'bg-[#F6F5FB] opacity-45'
                }`}
                style={{
                  borderColor: on ? color : '#E4E0F0',
                  color: on ? color : '#6E6A85',
                }}
                title={p ? `CH${ch}: ${p.label}` : `CH${ch} (select a wire or place a Scope Probe)`}
              >
                <span>CH{ch}</span>
                {p && <span className="max-w-[56px] truncate font-normal text-[#6E6A85]">{p.label}</span>}
              </button>
            );
          })}
        </div>

        {/* Timebase / Scale / Trigger */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-[#6E6A85]">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Time</span>
            <select
              value={timeDivSec}
              onChange={(e) => setTimeDivSec(Number(e.target.value))}
              className="rounded-md border border-[#E4E0F0] bg-white px-1.5 py-0.5 font-mono-num text-[11px] text-[#1B1530]"
            >
              {TIME_DIV_OPTIONS.map((o) => (
                <option key={o.sec} value={o.sec}>
                  {o.label}/div
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1 text-[#6E6A85]">
            <span className="text-[10px] font-semibold uppercase tracking-wider">Scale</span>
            <select
              value={voltDiv}
              onChange={(e) => setVoltDiv(Number(e.target.value))}
              className="rounded-md border border-[#E4E0F0] bg-white px-1.5 py-0.5 font-mono-num text-[11px] text-[#1B1530]"
            >
              {VOLT_DIV_OPTIONS.map((o) => (
                <option key={o.volts} value={o.volts}>
                  {o.label}/div
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handleAutoScale}
            className="flex items-center gap-1 rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1B1530] hover:bg-[#EFEAFD] hover:text-[#6C3BE8]"
            title="Auto-fit vertical scale to active traces"
          >
            <Maximize2 className="h-3 w-3" /> Auto
          </button>

          <span className="h-3.5 w-px bg-[#E4E0F0]" />

          {/* Trigger Controls */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              Trig
            </span>
            <select
              value={trigMode}
              onChange={(e) => {
                setTrigMode(e.target.value as TriggerMode);
                setSingleCapturedWindow(null);
              }}
              className="rounded-md border border-[#E4E0F0] bg-white px-1.5 py-0.5 text-[11px] text-[#1B1530]"
            >
              <option value="auto">Auto</option>
              <option value="normal">Normal</option>
              <option value="single">Single</option>
            </select>
            {trigMode === 'single' && singleCapturedWindow && (
              <button
                type="button"
                onClick={() => setSingleCapturedWindow(null)}
                className="rounded-md bg-[#EFEAFD] px-1.5 py-0.5 text-[10px] font-semibold text-[#6C3BE8]"
              >
                Re-arm
              </button>
            )}
            <select
              value={trigCh}
              onChange={(e) => setTrigCh(Number(e.target.value) as ScopeChannelId)}
              className="rounded-md border border-[#E4E0F0] bg-white px-1 py-0.5 font-mono-num text-[11px] text-[#1B1530]"
            >
              <option value={1}>CH1</option>
              <option value={2}>CH2</option>
              <option value={3}>CH3</option>
              <option value={4}>CH4</option>
            </select>
            <button
              type="button"
              onClick={() => setTrigEdge((e) => (e === 'rising' ? 'falling' : 'rising'))}
              className="rounded-md border border-[#E4E0F0] bg-white px-1.5 py-0.5 font-mono-num text-[11px] text-[#1B1530] hover:bg-[#EFEAFD]"
              title="Toggle trigger slope"
            >
              {trigEdge === 'rising' ? 'Rise' : 'Fall'}
            </button>
            <input
              type="number"
              step={0.1}
              value={trigLevel}
              onChange={(e) => setTrigLevel(Number(e.target.value))}
              aria-label="Trigger level (V)"
              className="w-14 rounded-md border border-[#E4E0F0] bg-white px-1.5 py-0.5 font-mono-num text-[11px] text-[#1B1530]"
            />
            <span className="font-mono-num text-[10px] text-[#6E6A85]">V</span>
          </div>

          <span className="h-3.5 w-px bg-[#E4E0F0]" />

          {/* Cursors, Hold, Measure, FFT, Clear */}
          <button
            type="button"
            onClick={() => setCursorsOn((c) => !c)}
            aria-pressed={cursorsOn}
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              cursorsOn
                ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                : 'border-[#E4E0F0] bg-white text-[#6E6A85] hover:text-[#1B1530]'
            }`}
          >
            <Crosshair className="h-3 w-3" /> Cursors
          </button>

          <button
            type="button"
            onClick={() => setAnalysisTab((t) => (t === 'measure' ? 'none' : 'measure'))}
            aria-pressed={analysisTab === 'measure'}
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              analysisTab === 'measure'
                ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                : 'border-[#E4E0F0] bg-white text-[#6E6A85] hover:text-[#1B1530]'
            }`}
          >
            <Activity className="h-3 w-3" /> Measure
          </button>

          <button
            type="button"
            onClick={() => setAnalysisTab((t) => (t === 'fft' ? 'none' : 'fft'))}
            aria-pressed={analysisTab === 'fft'}
            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              analysisTab === 'fft'
                ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                : 'border-[#E4E0F0] bg-white text-[#6E6A85] hover:text-[#1B1530]'
            }`}
          >
            FFT
          </button>

          <button
            type="button"
            onClick={toggleHold}
            aria-pressed={hold}
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              hold
                ? 'border-[#E8A317] bg-[#FEF9EC] text-[#B57B0A]'
                : 'border-[#E4E0F0] bg-white text-[#1B1530] hover:bg-[#F6F5FB]'
            }`}
          >
            {hold ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {hold ? 'Resume' : 'Hold'}
          </button>

          <button
            type="button"
            onClick={() => {
              setFrozenData(null);
              setHold(false);
              setSingleCapturedWindow(null);
              onClearScope();
            }}
            className="rounded-md border border-[#E4E0F0] bg-white p-1 text-[#6E6A85] hover:text-[#E5484D]"
            title="Clear trace buffer"
            aria-label="Clear scope buffer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Main Plot + Optional Measure/FFT Side Drawer */}
      <div className="relative flex min-h-0 flex-1">
        <div ref={containerRef} className="relative min-w-0 flex-1">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            className={`h-full w-full block ${cursorsOn ? 'cursor-crosshair' : 'cursor-default'}`}
          />

          {/* Empty probe prompt overlay */}
          {probeTargets.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rounded-xl border border-[#E4E0F0] bg-white/95 px-3.5 py-2 text-[12px] text-[#6E6A85] shadow-xs">
                Click any wire to attach <span className="font-mono-num font-semibold text-[#6C3BE8]">CH1–CH4</span> or place a Scope Probe from the palette.
              </div>
            </div>
          )}

          {/* Cursor delta strip */}
          {cursorsOn && (
            <div className="pointer-events-none absolute right-4 top-2 flex items-center gap-3 rounded-lg border border-[#E4E0F0] bg-white/95 px-2.5 py-1 font-mono-num text-[10.5px] shadow-xs">
              <span className="text-[#6C3BE8]">
                ΔT={formatSI(dtCursor, 's')} ({dtCursor > 1e-9 ? formatSI(1 / dtCursor, 'Hz') : '—'})
              </span>
              <span className="text-[#B57B0A]">
                V1={cursorV1.toFixed(2)}V · V2={cursorV2.toFixed(2)}V · ΔV={dvCursor.toFixed(2)}V
              </span>
            </div>
          )}
        </div>

        {/* Measure / FFT Side Drawer */}
        {analysisTab !== 'none' && (
          <div className="w-[265px] shrink-0 border-l border-[#E4E0F0] bg-[#F6F5FB]/45 p-2.5 overflow-y-auto thin-scroll">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                {analysisTab === 'measure' ? 'Waveform Measurements' : 'FFT Spectrum (Hann)'}
              </span>
              <select
                value={measureCh}
                onChange={(e) => setMeasureCh(Number(e.target.value) as ScopeChannelId)}
                className="rounded-md border border-[#E4E0F0] bg-white px-1.5 py-0.5 font-mono-num text-[10.5px] font-semibold"
                style={{ color: SCOPE_CHANNEL_COLORS[measureCh] }}
              >
                <option value={1}>CH1</option>
                <option value={2}>CH2</option>
                <option value={3}>CH3</option>
                <option value={4}>CH4</option>
              </select>
            </div>

            {analysisTab === 'measure' && (
              measResult ? (
                <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="rounded-lg border border-[#E4E0F0] bg-white px-2 py-1">
                    <dt className="text-[9.5px] uppercase text-[#6E6A85]">Min / Max</dt>
                    <dd className="font-mono-num font-semibold text-[#1B1530]">
                      {measResult.min.toFixed(2)} / {measResult.max.toFixed(2)} V
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E0F0] bg-white px-2 py-1">
                    <dt className="text-[9.5px] uppercase text-[#6E6A85]">Pk-Pk</dt>
                    <dd className="font-mono-num font-semibold text-[#1B1530]">
                      {measResult.peakToPeak.toFixed(3)} V
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E0F0] bg-white px-2 py-1">
                    <dt className="text-[9.5px] uppercase text-[#6E6A85]">Average</dt>
                    <dd className="font-mono-num font-semibold text-[#1B1530]">
                      {measResult.average.toFixed(3)} V
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E0F0] bg-white px-2 py-1">
                    <dt className="text-[9.5px] uppercase text-[#6E6A85]">RMS</dt>
                    <dd className="font-mono-num font-semibold text-[#1B1530]">
                      {measResult.rms.toFixed(3)} V
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E0F0] bg-white px-2 py-1">
                    <dt className="text-[9.5px] uppercase text-[#6E6A85]">Frequency</dt>
                    <dd className="font-mono-num font-semibold text-[#6C3BE8]">
                      {measResult.frequencyHz !== null ? formatSI(measResult.frequencyHz, 'Hz') : 'DC / —'}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#E4E0F0] bg-white px-2 py-1">
                    <dt className="text-[9.5px] uppercase text-[#6E6A85]">Duty Cycle</dt>
                    <dd className="font-mono-num font-semibold text-[#1B1530]">
                      {measResult.dutyCyclePct !== null ? `${measResult.dutyCyclePct.toFixed(1)}%` : '—'}
                    </dd>
                  </div>
                  <div className="col-span-2 rounded-lg border border-[#E4E0F0] bg-white px-2 py-1 flex items-center justify-between">
                    <dt className="text-[9.5px] uppercase text-[#6E6A85]">Rise Time (10–90%)</dt>
                    <dd className="font-mono-num font-semibold text-[#1B1530]">
                      {measResult.riseTimeSec !== null ? formatSI(measResult.riseTimeSec, 's') : '—'}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-[11px] text-[#6E6A85]">
                  No active waveform samples on CH{measureCh} in current time window.
                </p>
              )
            )}

            {analysisTab === 'fft' && (
              <div className="mt-2 space-y-1.5">
                <canvas
                  ref={fftCanvasRef}
                  className="h-[112px] w-full rounded-lg border border-[#E4E0F0] bg-white"
                />
                {fftResult && (
                  <div className="flex items-center justify-between text-[11px] font-mono-num">
                    <span className="text-[#6E6A85]">Peak</span>
                    <span className="font-semibold text-[#6C3BE8]">
                      {formatSI(fftResult.peakFreqHz, 'Hz')} ({fftResult.peakMagV.toFixed(2)} V)
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
