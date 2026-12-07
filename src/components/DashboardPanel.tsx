import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FileArchive,
  FileText,
  Gauge,
  LayoutGrid,
  SlidersHorizontal,
} from 'lucide-react';
import { COMPARISON_TASK, deriveMcs51MachineCycles, deriveRv32iPipeline, runRiscVsCiscComparison } from '../cpu/architectureModel';
import type { McuSnapshot } from '../cpu/types';
import {
  computeGaugeMetrics,
  computeHealthSummary,
  computeLogicSummary,
  computeScopeSummary,
  DASHBOARD_WIDGET_DEFS,
  DashboardWidgetId,
  extractWatchRegisters,
} from '../export/dashboardCapture';
import { SCOPE_CHANNEL_COLORS } from '../solver/partsCatalog';
import type {
  CircuitSchematic,
  ComponentInstance,
  ProbeTarget,
  SolverResult,
  ThermalPartState,
} from '../solver/types';
import { formatSI } from '../solver/units';
import type { ScopeBufferData } from './ScopePanel';

interface DashboardPanelProps {
  schematic: CircuitSchematic;
  solverResult: SolverResult | null;
  thermalStates: Record<string, ThermalPartState>;
  scopeBufferRef: React.MutableRefObject<ScopeBufferData>;
  scopeRevision: number;
  probeTargets: ProbeTarget[];
  mcuComponents: ComponentInstance[];
  activeMcuComponent: ComponentInstance | null;
  activeMcuSnapshot?: McuSnapshot;
  enabledWidgets: DashboardWidgetId[];
  onToggleWidget: (id: DashboardWidgetId) => void;
  onResetWidgets: () => void;
  onSelectMcu: (compId: string) => void;
  onSelectComponent: (compId: string) => void;
  onExportPdf: () => void;
  onExportZip: () => void;
  onOpenArchitecture: () => void;
}

const MiniGauge: React.FC<{
  label: string;
  valueText: string;
  pct: number;
  toneColor: string;
}> = ({ label, valueText, pct, toneColor }) => {
  const clamped = Math.max(0, Math.min(1, pct));
  const r = 24;
  const cx = 32;
  const cy = 30;
  const startX = cx - r;
  const startY = cy;
  const angle = Math.PI * (1 - clamped);
  const endX = cx + r * Math.cos(angle);
  const endY = cy - r * Math.sin(angle);
  const largeArc = 0;

  return (
    <div className="flex flex-col items-center">
      <svg width="64" height="38" viewBox="0 0 64 38" aria-hidden="true">
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="#EBE7F6"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {clamped > 0.01 && (
          <path
            d={`M ${startX} ${startY} A ${r} ${r} 0 ${largeArc} 1 ${endX.toFixed(1)} ${endY.toFixed(1)}`}
            fill="none"
            stroke={toneColor}
            strokeWidth="5"
            strokeLinecap="round"
          />
        )}
      </svg>
      <div className="font-mono-num -mt-2 text-[11px] font-semibold text-[#1B1530]">
        {valueText}
      </div>
      <div className="text-[9.5px] text-[#6E6A85]">{label}</div>
    </div>
  );
};

export const DashboardPanel: React.FC<DashboardPanelProps> = ({
  schematic,
  solverResult,
  thermalStates,
  scopeBufferRef,
  scopeRevision,
  probeTargets,
  mcuComponents,
  activeMcuComponent,
  activeMcuSnapshot,
  enabledWidgets,
  onToggleWidget,
  onResetWidgets,
  onSelectMcu,
  onSelectComponent,
  onExportPdf,
  onExportZip,
  onOpenArchitecture,
}) => {
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const gauges = useMemo(
    () => computeGaugeMetrics(schematic, solverResult).slice(0, 6),
    [schematic, solverResult]
  );

  const health = useMemo(
    () => computeHealthSummary(schematic, solverResult, thermalStates),
    [schematic, solverResult, thermalStates]
  );

  const scopeData = scopeBufferRef.current;
  const scopeSummary = useMemo(
    () => computeScopeSummary(scopeData, probeTargets),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopeData, probeTargets, scopeRevision]
  );

  const logicSummary = useMemo(
    () => computeLogicSummary(scopeData, probeTargets),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopeData, probeTargets, scopeRevision]
  );

  const watchRegs = useMemo(
    () => extractWatchRegisters(activeMcuSnapshot),
    [activeMcuSnapshot]
  );

  const archSummary = useMemo(() => {
    const benchmark = runRiscVsCiscComparison(
      COMPARISON_TASK.rv32iSource,
      COMPARISON_TASK.mcs51Source,
      1_000_000,
      '12t'
    );
    const liveRv =
      activeMcuSnapshot?.arch === 'rv32i' && (activeMcuSnapshot.trace?.length ?? 0) > 0
        ? deriveRv32iPipeline(activeMcuSnapshot.trace!)
        : null;
    const live8051 =
      activeMcuSnapshot?.arch === 'mcs51' && (activeMcuSnapshot.trace?.length ?? 0) > 0
        ? deriveMcs51MachineCycles(activeMcuSnapshot.trace!, '12t')
        : null;
    return { benchmark, liveRv, live8051 };
  }, [activeMcuSnapshot]);

  const isEnabled = (id: DashboardWidgetId) => enabledWidgets.includes(id);

  return (
    <div className="flex h-full flex-col bg-[#FFFFFF]">
      {/* Dashboard Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0F0] bg-[#FAF9FD] px-3 py-1.5">
        <div className="flex items-center gap-2 text-[11px] text-[#6E6A85]">
          <LayoutGrid className="h-3.5 w-3.5 text-[#6C3BE8]" />
          <span className="font-semibold text-[#1B1530]">Student Dashboard</span>
          <span aria-hidden="true">·</span>
          <span>
            {enabledWidgets.length} of {DASHBOARD_WIDGET_DEFS.length} widgets active
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCustomizeOpen((o) => !o)}
            className={`flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              customizeOpen
                ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                : 'border-[#E4E0F0] bg-white text-[#1B1530] hover:border-[#6C3BE8]'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" /> Choose Widgets
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-[#E4E0F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
          >
            <FileText className="h-3 w-3 text-[#6C3BE8]" /> Export PDF Report
          </button>

          <button
            type="button"
            onClick={onExportZip}
            className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md bg-[#6C3BE8] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#5B2DD0]"
          >
            <FileArchive className="h-3 w-3" /> Export All (.zip)
          </button>
        </div>
      </div>

      {/* Widget Selector Drawer */}
      {customizeOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0F0] bg-[#F6F5FB] px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DASHBOARD_WIDGET_DEFS.map((w) => {
              const active = isEnabled(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onToggleWidget(w.id)}
                  title={w.description}
                  className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#4820B0]'
                      : 'border-[#E4E0F0] bg-white text-[#6E6A85] hover:text-[#1B1530]'
                  }`}
                >
                  <span className="font-mono-num text-[10px]">{active ? '✓' : '+'}</span>
                  <span>{w.title}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onResetWidgets}
            className="whitespace-nowrap shrink-0 text-[11px] font-medium text-[#6C3BE8] hover:underline"
          >
            Select All
          </button>
        </div>
      )}

      {/* Widget Grid */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-3">
        {enabledWidgets.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#D8D2EA] bg-[#FAF9FD] p-6 text-center">
            <div className="text-[13px] font-semibold text-[#1B1530]">No dashboard widgets selected</div>
            <p className="mt-1 text-[12px] text-[#6E6A85]">
              Click &quot;Choose Widgets&quot; above to add voltage/current gauges, health summary, MCU watch, waveforms, or architecture stats.
            </p>
            <button
              type="button"
              onClick={onResetWidgets}
              className="mt-3 rounded-lg bg-[#6C3BE8] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#5B2DD0]"
            >
              Restore All Widgets
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {/* 1. VOLTAGE & CURRENT GAUGES */}
            {isEnabled('gauges') && (
              <div className="rounded-xl border border-[#E4E0F0] bg-white p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1B1530]">
                    <Gauge className="h-3.5 w-3.5 text-[#6C3BE8]" />
                    <span>Voltage &amp; Current Gauges</span>
                  </div>
                  <span className="font-mono-num text-[10px] text-[#6E6A85]">
                    Top {gauges.length} parts
                  </span>
                </div>

                {gauges.length === 0 ? (
                  <div className="py-4 text-center text-[11px] text-[#6E6A85]">
                    Place components to monitor live voltage &amp; current gauges.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {gauges.slice(0, 4).map((g) => {
                      const toneColor =
                        g.state === 'FAILED' || g.ratingPct > 100
                          ? '#E5484D'
                          : g.ratingPct > 70
                          ? '#E8A317'
                          : '#1FA971';
                      const vNorm = Math.min(1, Math.abs(g.voltageV) / 12);
                      const iNorm = Math.min(1, Math.abs(g.currentA) / 0.05);
                      return (
                        <button
                          key={g.componentId}
                          type="button"
                          onClick={() => onSelectComponent(g.componentId)}
                          className="rounded-lg border border-[#F1EFF8] bg-[#FAF9FD] p-1.5 text-left transition-colors hover:border-[#6C3BE8]/40"
                        >
                          <div className="flex items-center justify-between text-[10.5px]">
                            <span className="font-semibold text-[#1B1530]">{g.ref}</span>
                            <span
                              className="font-mono-num text-[9.5px] font-semibold"
                              style={{ color: toneColor }}
                            >
                              {g.ratingPct.toFixed(0)}% load
                            </span>
                          </div>
                          <div className="mt-1 grid grid-cols-2 gap-1">
                            <MiniGauge
                              label="Voltage"
                              valueText={formatSI(g.voltageV, 'V')}
                              pct={vNorm}
                              toneColor="#6C3BE8"
                            />
                            <MiniGauge
                              label="Current"
                              valueText={formatSI(g.currentA, 'A')}
                              pct={iNorm}
                              toneColor={toneColor}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 2. HEALTH SUMMARY */}
            {isEnabled('health') && (
              <div className="rounded-xl border border-[#E4E0F0] bg-white p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1B1530]">
                    {health.statusLabel === 'Faulted' ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-[#E5484D]" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#1FA971]" />
                    )}
                    <span>Health Summary</span>
                  </div>
                  <span
                    className={`font-mono-num text-[10.5px] font-semibold ${
                      health.statusLabel === 'Faulted'
                        ? 'text-[#E5484D]'
                        : health.statusLabel === 'Caution'
                        ? 'text-[#B57B0A]'
                        : 'text-[#158457]'
                    }`}
                  >
                    {health.statusLabel}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-lg border border-[#F1EFF8] bg-[#EFFAF5] py-1.5">
                    <div className="font-mono-num text-[13px] font-semibold text-[#158457]">
                      {health.okCount}
                    </div>
                    <div className="text-[9.5px] text-[#6E6A85]">OK</div>
                  </div>
                  <div className="rounded-lg border border-[#F1EFF8] bg-[#FEF9EC] py-1.5">
                    <div className="font-mono-num text-[13px] font-semibold text-[#B57B0A]">
                      {health.warningCount + health.underdrivenCount}
                    </div>
                    <div className="text-[9.5px] text-[#6E6A85]">Warn</div>
                  </div>
                  <div className="rounded-lg border border-[#F1EFF8] bg-[#FDF2F2] py-1.5">
                    <div className="font-mono-num text-[13px] font-semibold text-[#E5484D]">
                      {health.failedCount + health.overloadedCount}
                    </div>
                    <div className="text-[9.5px] text-[#6E6A85]">Faulted</div>
                  </div>
                  <div className="rounded-lg border border-[#F1EFF8] bg-[#FAF9FD] py-1.5">
                    <div className="font-mono-num text-[13px] font-semibold text-[#1B1530]">
                      {(health.maxThermalRatio * 100).toFixed(0)}%
                    </div>
                    <div className="text-[9.5px] text-[#6E6A85]">Max Heat</div>
                  </div>
                </div>

                <div className="mt-2 space-y-1 text-[10.5px]">
                  {health.faultItems.length === 0 ? (
                    <div className="text-[#6E6A85]">
                      {health.totalParts === 0
                        ? 'Empty schematic — place components to run health diagnostics.'
                        : `All ${health.totalParts} parts within safe thermal and electrical ratings.`}
                    </div>
                  ) : (
                    health.faultItems.slice(0, 3).map((item, idx) => (
                      <div key={idx} className="truncate text-[#E5484D]">
                        <span className="font-semibold">{item.ref}:</span> {item.reason}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 3. MCU REGISTER WATCH */}
            {isEnabled('mcuWatch') && (
              <div className="rounded-xl border border-[#E4E0F0] bg-white p-2.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1B1530]">
                    <Cpu className="h-3.5 w-3.5 text-[#6C3BE8]" />
                    <span>MCU Register Watch</span>
                  </div>
                  {mcuComponents.length > 0 && (
                    <select
                      aria-label="Dashboard MCU selector"
                      value={activeMcuComponent?.id ?? ''}
                      onChange={(e) => onSelectMcu(e.target.value)}
                      className="rounded border border-[#E4E0F0] bg-[#FAF9FD] px-1.5 py-0.5 font-mono-num text-[10px] text-[#1B1530]"
                    >
                      {mcuComponents.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.ref} ({m.type === 'rv32i_mcu' ? 'RV32I' : '8051'})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {!activeMcuSnapshot ? (
                  <div className="py-5 text-center text-[11px] text-[#6E6A85]">
                    No MCU in circuit or simulation not yet stepped.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] text-[#6E6A85]">
                      <span className="font-mono-num text-[#1B1530]">
                        PC 0x{activeMcuSnapshot.pc.toString(16).padStart(4, '0').toUpperCase()}
                      </span>
                      <span className="font-mono-num">
                        {activeMcuSnapshot.cycles} cyc ·{' '}
                        {activeMcuSnapshot.brownOut
                          ? 'BOR'
                          : activeMcuSnapshot.sleeping
                          ? 'SLEEP'
                          : activeMcuSnapshot.halted
                          ? 'HALT'
                          : 'RUN'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {watchRegs.slice(0, 8).map((reg) => (
                        <div
                          key={reg.name}
                          className={`flex items-center justify-between rounded border px-1.5 py-0.5 font-mono-num text-[10px] ${
                            reg.changed
                              ? 'border-[#6C3BE8]/40 bg-[#EFEAFD] text-[#4820B0]'
                              : 'border-[#F1EFF8] bg-[#FAF9FD] text-[#1B1530]'
                          }`}
                        >
                          <span className="font-semibold">{reg.alias ?? reg.name}</span>
                          <span>
                            0x
                            {(reg.value >>> 0)
                              .toString(16)
                              .padStart(reg.widthBits / 4, '0')
                              .toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 4. SCOPE SNAPSHOT */}
            {isEnabled('scopeSnapshot') && (
              <div className="rounded-xl border border-[#E4E0F0] bg-white p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1B1530]">
                    <Activity className="h-3.5 w-3.5 text-[#6C3BE8]" />
                    <span>Scope Snapshot</span>
                  </div>
                  <span className="font-mono-num text-[10px] text-[#6E6A85]">
                    {scopeSummary.sampleCount} samples
                  </span>
                </div>

                <div className="h-[88px] w-full rounded-lg border border-[#F1EFF8] bg-[#FAF9FD] p-1">
                  {scopeSummary.channels.length === 0 || scopeData.times.length < 2 ? (
                    <div className="flex h-full items-center justify-center text-[10.5px] text-[#6E6A85]">
                      Probe a wire or run simulation to capture Scope traces.
                    </div>
                  ) : (
                    <svg viewBox="0 0 280 72" className="h-full w-full">
                      {[18, 36, 54].map((gy) => (
                        <line key={gy} x1={0} y1={gy} x2={280} y2={gy} stroke="#EAE6F5" strokeWidth={0.8} />
                      ))}
                      {scopeSummary.channels.map((ch) => {
                        const arr = scopeData.ch[ch.channel - 1];
                        const times = scopeData.times;
                        const minV = Math.min(0, ...scopeSummary.channels.map((c) => c.minV));
                        const maxV = Math.max(5, ...scopeSummary.channels.map((c) => c.maxV));
                        const spanV = Math.max(0.5, maxV - minV);
                        const t0 = scopeSummary.tStartSec;
                        const tSpan = Math.max(1e-9, scopeSummary.tEndSec - t0);
                        const pts: string[] = [];
                        const step = Math.max(1, Math.floor(times.length / 100));
                        for (let i = 0; i < times.length; i += step) {
                          if (times[i] < t0) continue;
                          const x = ((times[i] - t0) / tSpan) * 280;
                          const y = 68 - ((arr[i] - minV) / spanV) * 64;
                          pts.push(`${x.toFixed(1)},${Math.max(2, Math.min(70, y)).toFixed(1)}`);
                        }
                        return (
                          <polyline
                            key={ch.channel}
                            fill="none"
                            stroke={ch.color}
                            strokeWidth={1.6}
                            points={pts.join(' ')}
                          />
                        );
                      })}
                    </svg>
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#6E6A85]">
                  {scopeSummary.channels.map((ch) => (
                    <span key={ch.channel} className="font-mono-num">
                      <span
                        className="mr-1 inline-block h-2 w-2 rounded-xs"
                        style={{ backgroundColor: SCOPE_CHANNEL_COLORS[ch.channel] }}
                      />
                      CH{ch.channel} {ch.vppV.toFixed(2)}Vpp
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 5. LOGIC SNAPSHOT */}
            {isEnabled('logicSnapshot') && (
              <div className="rounded-xl border border-[#E4E0F0] bg-white p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="text-[11.5px] font-semibold text-[#1B1530]">
                    Logic Snapshot (5V CMOS)
                  </div>
                  <span className="font-mono-num text-[10.5px] font-semibold text-[#6C3BE8]">
                    Bus {logicSummary.busHex}
                  </span>
                </div>

                {logicSummary.channels.length === 0 ? (
                  <div className="flex h-[88px] items-center justify-center rounded-lg border border-[#F1EFF8] bg-[#FAF9FD] text-[10.5px] text-[#6E6A85]">
                    No logic channels probed yet.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {logicSummary.channels.map((ch) => (
                      <div
                        key={ch.channel}
                        className="flex items-center justify-between rounded border border-[#F1EFF8] bg-[#FAF9FD] px-2 py-1 font-mono-num text-[10.5px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: ch.color }}
                          />
                          <span className="truncate font-semibold text-[#1B1530]">
                            CH{ch.channel} {ch.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[#6E6A85]">
                            ↑{ch.risingEdges} ↓{ch.fallingEdges}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              ch.level === '1'
                                ? 'bg-[#EFFAF5] text-[#158457]'
                                : ch.level === '0'
                                ? 'bg-[#F1EFF8] text-[#1B1530]'
                                : 'bg-[#FEF9EC] text-[#B57B0A]'
                            }`}
                          >
                            {ch.level}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 6. ARCHITECTURE STATS */}
            {isEnabled('archStats') && (
              <div className="rounded-xl border border-[#E4E0F0] bg-white p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="text-[11.5px] font-semibold text-[#1B1530]">
                    Architecture Stats (RISC vs CISC)
                  </div>
                  <button
                    type="button"
                    onClick={onOpenArchitecture}
                    className="flex items-center gap-1 text-[10.5px] font-medium text-[#6C3BE8] hover:underline"
                  >
                    <Download className="h-3 w-3 rotate-[-90deg]" /> Open View
                  </button>
                </div>

                <div className="space-y-1.5 text-[10.5px]">
                  {archSummary.liveRv && (
                    <div className="rounded-lg border border-[#D7CBF9] bg-[#FAF8FE] px-2 py-1 font-mono-num">
                      <div className="font-semibold text-[#4820B0]">Live RV32I Pipeline (Trace)</div>
                      <div className="text-[#1B1530]">
                        {archSummary.liveRv.instructionCount} inst · {archSummary.liveRv.totalCycles} clk · CPI {archSummary.liveRv.totalCpi.toFixed(2)}
                      </div>
                    </div>
                  )}
                  {archSummary.live8051 && (
                    <div className="rounded-lg border border-[#B8EBD5] bg-[#EFFAF5] px-2 py-1 font-mono-num">
                      <div className="font-semibold text-[#158457]">Live 8051 Machine Cycles</div>
                      <div className="text-[#1B1530]">
                        {archSummary.live8051.instructionCount} inst · {archSummary.live8051.totalMachineCycles} MC · {archSummary.live8051.totalClockCycles} clk
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5 font-mono-num">
                    <div className="rounded-lg border border-[#F1EFF8] bg-[#FAF9FD] p-1.5">
                      <div className="text-[9.5px] font-semibold text-[#4820B0]">RV32I Task</div>
                      <div className="text-[#1B1530]">
                        {archSummary.benchmark.rv32i.codeSizeBytes}B · {archSummary.benchmark.rv32i.instructionCount} inst
                      </div>
                      <div className="text-[#6E6A85]">
                        {archSummary.benchmark.rv32i.totalClockCycles} clk (CPI {archSummary.benchmark.rv32i.cpi.toFixed(2)})
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#F1EFF8] bg-[#FAF9FD] p-1.5">
                      <div className="text-[9.5px] font-semibold text-[#158457]">8051 Task (12T)</div>
                      <div className="text-[#1B1530]">
                        {archSummary.benchmark.mcs51.codeSizeBytes}B · {archSummary.benchmark.mcs51.instructionCount} inst
                      </div>
                      <div className="text-[#6E6A85]">
                        {archSummary.benchmark.mcs51.rawCyclesOrMc} MC · {archSummary.benchmark.mcs51.totalClockCycles} clk
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
