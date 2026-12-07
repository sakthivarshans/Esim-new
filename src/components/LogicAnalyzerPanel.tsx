import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Trash2 } from 'lucide-react';
import { SCOPE_CHANNEL_COLORS } from '../solver/partsCatalog';
import type { ProbeTarget, ScopeChannelId, SimEvent } from '../solver/types';
import { formatSI } from '../solver/units';
import type { ScopeBufferData } from './ScopePanel';

interface LogicAnalyzerPanelProps {
  bufferRef: React.MutableRefObject<ScopeBufferData>;
  sampleRevision: number;
  probeTargets: ProbeTarget[];
  events: SimEvent[];
  onClearScope: () => void;
}

type ThresholdPresetKey = 'cmos_5v' | 'cmos_3v3' | 'ttl';

const THRESHOLD_PRESETS: Record<
  ThresholdPresetKey,
  { label: string; vil: number; vih: number }
> = {
  cmos_5v: { label: '5V CMOS (1.5V / 3.5V)', vil: 1.5, vih: 3.5 },
  cmos_3v3: { label: '3.3V CMOS (1.0V / 2.3V)', vil: 1.0, vih: 2.3 },
  ttl: { label: 'TTL (0.8V / 2.0V)', vil: 0.8, vih: 2.0 },
};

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
];

type LogicBit = '0' | '1' | 'X';

function classifyVoltage(v: number, vil: number, vih: number): LogicBit {
  if (!Number.isFinite(v)) return 'X';
  if (v >= vih) return '1';
  if (v <= vil) return '0';
  return 'X';
}

export const LogicAnalyzerPanel: React.FC<LogicAnalyzerPanelProps> = ({
  bufferRef,
  sampleRevision,
  probeTargets,
  events,
  onClearScope,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [presetKey, setPresetKey] = useState<ThresholdPresetKey>('cmos_5v');
  const [timeDivSec, setTimeDivSec] = useState(2e-3);
  const [hold, setHold] = useState(false);
  const [frozenData, setFrozenData] = useState<ScopeBufferData | null>(null);
  const [cursorFrac, setCursorFrac] = useState<number | null>(null);
  const [enabledCh, setEnabledCh] = useState<Record<ScopeChannelId, boolean>>({
    1: true,
    2: true,
    3: true,
    4: true,
  });

  const preset = THRESHOLD_PRESETS[presetKey];
  const activeData = hold && frozenData ? frozenData : bufferRef.current;

  const probeByCh = useMemo(() => {
    const m = new Map<ScopeChannelId, ProbeTarget>();
    for (const p of probeTargets) m.set(p.channel, p);
    return m;
  }, [probeTargets]);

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

  const viewWindow = useMemo(() => {
    const span = timeDivSec * 10;
    const times = activeData.times;
    if (times.length === 0) return { tStart: 0, tEnd: span };
    const latest = times[times.length - 1];
    return {
      tStart: Math.max(0, latest - span),
      tEnd: Math.max(span, latest),
    };
  }, [activeData, timeDivSec, sampleRevision]);

  const summary = useMemo(() => {
    const times = activeData.times;
    const channels: ScopeChannelId[] = [1, 2, 3, 4];
    const risingCounts: Record<ScopeChannelId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const fallingCounts: Record<ScopeChannelId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const currentBits: Record<ScopeChannelId, LogicBit> = { 1: 'X', 2: 'X', 3: 'X', 4: 'X' };

    const targetTime =
      cursorFrac !== null
        ? viewWindow.tStart + cursorFrac * (viewWindow.tEnd - viewWindow.tStart)
        : times.length > 0
        ? times[times.length - 1]
        : 0;

    let sampleIdxAtCursor = times.length - 1;
    if (cursorFrac !== null && times.length > 0) {
      let bestDist = Infinity;
      for (let i = 0; i < times.length; i++) {
        const dist = Math.abs(times[i] - targetTime);
        if (dist < bestDist) {
          bestDist = dist;
          sampleIdxAtCursor = i;
        }
      }
    }

    for (const ch of channels) {
      const arr = activeData.ch[ch - 1];
      if (!probeByCh.has(ch) || arr.length === 0) continue;

      if (sampleIdxAtCursor >= 0 && sampleIdxAtCursor < arr.length) {
        currentBits[ch] = classifyVoltage(arr[sampleIdxAtCursor], preset.vil, preset.vih);
      }

      let prevStable: '0' | '1' | null = null;
      for (let i = 0; i < times.length; i++) {
        const t = times[i];
        if (t < viewWindow.tStart || t > viewWindow.tEnd) continue;
        const bit = classifyVoltage(arr[i], preset.vil, preset.vih);
        if (bit === '0' || bit === '1') {
          if (prevStable === '0' && bit === '1') risingCounts[ch]++;
          else if (prevStable === '1' && bit === '0') fallingCounts[ch]++;
          prevStable = bit;
        }
      }
    }

    const nibbleBits = ([4, 3, 2, 1] as ScopeChannelId[]).map((ch) =>
      probeByCh.has(ch) ? currentBits[ch] : '-'
    );
    const allKnown = ([1, 2, 3, 4] as ScopeChannelId[]).every(
      (ch) => !probeByCh.has(ch) || currentBits[ch] === '0' || currentBits[ch] === '1'
    );
    let busHex = '--';
    if (probeTargets.length > 0 && allKnown) {
      let val = 0;
      for (const ch of [1, 2, 3, 4] as ScopeChannelId[]) {
        if (probeByCh.has(ch) && currentBits[ch] === '1') {
          val |= 1 << (ch - 1);
        }
      }
      busHex = `0x${val.toString(16).toUpperCase()}`;
    }

    return {
      targetTime,
      risingCounts,
      fallingCounts,
      currentBits,
      busBin: nibbleBits.join(''),
      busHex,
    };
  }, [activeData, cursorFrac, viewWindow, preset, probeByCh, probeTargets.length, sampleRevision]);

  // Canvas draw
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = Math.max(120, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    const leftPad = 52;
    const plotW = Math.max(80, width - leftPad - 8);
    const channels: ScopeChannelId[] = ([1, 2, 3, 4] as ScopeChannelId[]).filter(
      (ch) => enabledCh[ch]
    );
    const laneCount = Math.max(1, channels.length);
    const laneH = height / laneCount;

    // Vertical time divisions (10 cols)
    ctx.strokeStyle = '#F0EDF7';
    ctx.lineWidth = 1;
    for (let col = 0; col <= 10; col++) {
      const x = Math.round(leftPad + (col / 10) * plotW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Lane dividers & labels
    for (let idx = 0; idx < channels.length; idx++) {
      const ch = channels[idx];
      const yTop = idx * laneH;
      const yMid = yTop + laneH * 0.5;
      const yLow = yTop + laneH * 0.78;
      const yHigh = yTop + laneH * 0.22;
      const color = SCOPE_CHANNEL_COLORS[ch];

      if (idx > 0) {
        ctx.strokeStyle = '#E4E0F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(yTop) + 0.5);
        ctx.lineTo(width, Math.round(yTop) + 0.5);
        ctx.stroke();
      }

      // Label column background
      ctx.fillStyle = '#F9F8FD';
      ctx.fillRect(0, yTop, leftPad - 1, laneH - 1);

      ctx.fillStyle = probeByCh.has(ch) ? color : '#9C96B0';
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(`D${ch - 1}`, 8, yMid - 7);

      ctx.fillStyle = '#6E6A85';
      ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        probeByCh.has(ch) ? `CH${ch}: ${summary.currentBits[ch]}` : 'NC',
        8,
        yMid + 7
      );

      // Subtle rail guides
      ctx.strokeStyle = '#F3F1FA';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(leftPad, yHigh);
      ctx.lineTo(width - 8, yHigh);
      ctx.moveTo(leftPad, yLow);
      ctx.lineTo(width - 8, yLow);
      ctx.stroke();
      ctx.setLineDash([]);

      // Plot waveform if probed
      const times = activeData.times;
      const arr = activeData.ch[ch - 1];
      if (!probeByCh.has(ch) || times.length === 0) continue;

      const tSpan = viewWindow.tEnd - viewWindow.tStart;
      if (tSpan <= 0) continue;

      const toX = (t: number) => leftPad + ((t - viewWindow.tStart) / tSpan) * plotW;

      // Find visible range
      let startIdx = 0;
      while (startIdx < times.length - 1 && times[startIdx + 1] < viewWindow.tStart) {
        startIdx++;
      }

      // Shade HIGH regions + Indeterminate regions first
      for (let i = startIdx; i < times.length; i++) {
        const t1 = Math.max(viewWindow.tStart, times[i]);
        const t2 =
          i + 1 < times.length ? Math.min(viewWindow.tEnd, times[i + 1]) : viewWindow.tEnd;
        if (t1 >= viewWindow.tEnd) break;
        if (t2 <= t1) continue;

        const x1 = toX(t1);
        const x2 = toX(t2);
        const bit = classifyVoltage(arr[i], preset.vil, preset.vih);

        if (bit === '1') {
          ctx.fillStyle = `${color}1A`;
          ctx.fillRect(x1, yHigh, Math.max(1, x2 - x1), yLow - yHigh);
        } else if (bit === 'X') {
          ctx.fillStyle = 'rgba(232, 163, 23, 0.14)';
          ctx.fillRect(x1, yHigh, Math.max(1, x2 - x1), yLow - yHigh);
        }
      }

      // Crisp stepped digital waveform trace
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let started = false;
      let prevY = yLow;
      for (let i = startIdx; i < times.length; i++) {
        const t = times[i];
        if (t > viewWindow.tEnd) {
          const xEnd = toX(viewWindow.tEnd);
          if (started) ctx.lineTo(xEnd, prevY);
          break;
        }
        const x = Math.max(leftPad, toX(t));
        const bit = classifyVoltage(arr[i], preset.vil, preset.vih);
        const y = bit === '1' ? yHigh : bit === '0' ? yLow : yMid;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, prevY);
          ctx.lineTo(x, y);
        }
        prevY = y;
      }
      ctx.stroke();
    }

    // Failure event markers
    const tSpan = viewWindow.tEnd - viewWindow.tStart;
    if (tSpan > 0) {
      for (const evt of events) {
        if (evt.severity !== 'error') continue;
        const tSec = evt.simTimeMs / 1000;
        if (tSec < viewWindow.tStart || tSec > viewWindow.tEnd) continue;
        const x = leftPad + ((tSec - viewWindow.tStart) / tSpan) * plotW;
        ctx.strokeStyle = '#E5484D';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Hover cursor line
    if (cursorFrac !== null) {
      const cx = leftPad + cursorFrac * plotW;
      ctx.strokeStyle = '#6C3BE8';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Left axis border
    ctx.strokeStyle = '#E4E0F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftPad - 0.5, 0);
    ctx.lineTo(leftPad - 0.5, height);
    ctx.stroke();
  }, [
    activeData,
    enabledCh,
    events,
    probeByCh,
    preset,
    summary,
    viewWindow,
    cursorFrac,
    sampleRevision,
  ]);

  return (
    <div className="flex h-full flex-col">
      {/* Control strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0F0] bg-[#FAF9FD] px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Logic threshold family */}
          <label className="flex items-center gap-1 text-[11px] text-[#6E6A85]">
            <span>Logic</span>
            <select
              aria-label="Logic threshold standard"
              value={presetKey}
              onChange={(e) => setPresetKey(e.target.value as ThresholdPresetKey)}
              className="rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 font-mono-num text-[11px] text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
            >
              {(Object.keys(THRESHOLD_PRESETS) as ThresholdPresetKey[]).map((k) => (
                <option key={k} value={k}>
                  {THRESHOLD_PRESETS[k].label}
                </option>
              ))}
            </select>
          </label>

          {/* Timebase */}
          <label className="flex items-center gap-1 text-[11px] text-[#6E6A85]">
            <span>Time/div</span>
            <select
              aria-label="Logic analyzer timebase"
              value={timeDivSec}
              onChange={(e) => setTimeDivSec(Number(e.target.value))}
              className="rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 font-mono-num text-[11px] text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
            >
              {TIME_DIV_OPTIONS.map((o) => (
                <option key={o.sec} value={o.sec}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          {/* Channel toggles */}
          <div className="flex items-center gap-1">
            {([1, 2, 3, 4] as ScopeChannelId[]).map((ch) => {
              const color = SCOPE_CHANNEL_COLORS[ch];
              const on = enabledCh[ch];
              const probed = probeByCh.has(ch);
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setEnabledCh((prev) => ({ ...prev, [ch]: !prev[ch] }))}
                  className={`flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-semibold transition-colors ${
                    on
                      ? 'border-[#E4E0F0] bg-white text-[#1B1530]'
                      : 'border-transparent bg-[#F1EFF8] text-[#9C96B0]'
                  }`}
                  title={probed ? `Toggle D${ch - 1} (CH${ch})` : `CH${ch} not probed`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-xs"
                    style={{ backgroundColor: probed ? color : '#D2CDE3' }}
                  />
                  <span>D{ch - 1}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Bus state readout */}
          <div className="flex items-center gap-2 rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 font-mono-num text-[11px]">
            <span className="text-[#6E6A85]">
              {cursorFrac !== null ? `t=${formatSI(summary.targetTime, 's')}` : 'BUS D3..D0'}
            </span>
            <span className="font-semibold text-[#1B1530]">{summary.busBin}</span>
            <span className="font-semibold text-[#6C3BE8]">{summary.busHex}</span>
          </div>

          <button
            type="button"
            onClick={toggleHold}
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
              hold
                ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                : 'border-[#E4E0F0] bg-white text-[#1B1530] hover:bg-[#F6F5FB]'
            }`}
          >
            {hold ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span>{hold ? 'Resume' : 'Hold'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFrozenData(null);
              setHold(false);
              onClearScope();
            }}
            className="flex items-center gap-1 rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 text-[11px] text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530]"
            title="Clear captured waveform buffer"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>
      </div>

      {/* Waveform canvas */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-0"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const leftPad = 52;
          const plotW = Math.max(80, rect.width - leftPad - 8);
          const relX = e.clientX - rect.left - leftPad;
          if (relX >= 0 && relX <= plotW) {
            setCursorFrac(relX / plotW);
          } else {
            setCursorFrac(null);
          }
        }}
        onMouseLeave={() => setCursorFrac(null)}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
        {probeTargets.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12">
            <div className="rounded-xl border border-[#E4E0F0] bg-white/95 px-3.5 py-2 text-[12px] text-[#6E6A85] shadow-xs">
              Attach <span className="font-semibold text-[#6C3BE8]">CH1–CH4 Scope Probes</span> to wires or Logic Gate outputs to capture digital timing waveforms.
            </div>
          </div>
        )}
      </div>

      {/* Edge-count footer */}
      <div className="flex items-center justify-between border-t border-[#E4E0F0] bg-[#FAF9FD] px-3 py-1 text-[11px] font-mono-num text-[#6E6A85]">
        <div className="flex flex-wrap items-center gap-3">
          {([1, 2, 3, 4] as ScopeChannelId[]).map((ch) => {
            if (!probeByCh.has(ch)) return null;
            return (
              <span key={ch} className="flex items-center gap-1">
                <span
                  className="inline-block h-2 w-2 rounded-xs"
                  style={{ backgroundColor: SCOPE_CHANNEL_COLORS[ch] }}
                />
                <span className="text-[#1B1530]">D{ch - 1}:</span>
                <span>↑{summary.risingCounts[ch]}</span>
                <span>↓{summary.fallingCounts[ch]}</span>
              </span>
            );
          })}
        </div>
        <span>
          Window {formatSI(viewWindow.tEnd - viewWindow.tStart, 's')} ({formatSI(timeDivSec, 's')}/div)
        </span>
      </div>
    </div>
  );
};
