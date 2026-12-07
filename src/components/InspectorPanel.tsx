import React, { useEffect, useState } from 'react';
import { FlipHorizontal, RotateCw, Trash2, Wrench } from 'lucide-react';
import { getPinWorldPos } from '../solver/dcSolver';
import { PARTS_BY_TYPE, SCOPE_CHANNEL_COLORS } from '../solver/partsCatalog';
import type {
  CircuitSchematic,
  ComponentInstance,
  OperatingState,
  PropDef,
  ScopeChannelId,
  SolverResult,
  ThermalPartState,
} from '../solver/types';
import { formatSI, formatSIMeter, parseSIValue } from '../solver/units';
import { pointHitsWire } from '../state/projectModel';

interface InspectorPanelProps {
  schematic: CircuitSchematic;
  selectedCompIds: string[];
  selectedWireIds: string[];
  solverResult: SolverResult | null;
  thermalStates: Record<string, ThermalPartState>;
  onUpdateProp: (compId: string, key: string, value: number | boolean | string) => void;
  onUpdateMeta: (name: string, studentName: string) => void;
  onReplaceFailedPart: (compId: string) => void;
  onRotateSelected: () => void;
  onFlipSelected: () => void;
  onDeleteSelected: () => void;
  onSelectComponent: (compId: string) => void;
  onSetWireProbe?: (wireId: string, channel?: ScopeChannelId) => void;
  onOpenMcuDockTab?: (tab: 'code' | 'registers' | 'uart' | 'architecture') => void;
}

function getStatusTone(state: OperatingState): { text: string; bg: string; border: string } {
  switch (state) {
    case 'FAILED':
    case 'OVERLOADED':
      return { text: 'text-[#E5484D]', bg: 'bg-[#FDF2F2]', border: 'border-[#E5484D]/35' };
    case 'UNDERDRIVEN':
    case 'CC_MODE':
      return { text: 'text-[#B57B0A]', bg: 'bg-[#FEF9EC]', border: 'border-[#E8A317]/40' };
    case 'OPEN':
    case 'OFF':
      return { text: 'text-[#6E6A85]', bg: 'bg-[#F6F5FB]', border: 'border-[#E4E0F0]' };
    case 'OK':
    default:
      return { text: 'text-[#158457]', bg: 'bg-[#EFFAF5]', border: 'border-[#1FA971]/35' };
  }
}

function getBarColor(pct: number): string {
  if (pct > 100) return '#E5484D';
  if (pct > 70) return '#E8A317';
  return '#1FA971';
}

const SiPropertyInput: React.FC<{
  compId: string;
  prop: PropDef;
  value: number;
  onCommit: (val: number) => void;
}> = ({ compId, prop, value, onCommit }) => {
  const [draft, setDraft] = useState(formatSI(value, prop.unit ?? ''));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(formatSI(value, prop.unit ?? ''));
    setError(null);
  }, [compId, value, prop.unit]);

  const commit = () => {
    const parsed = parseSIValue(draft);
    if (parsed === null) {
      setError('Invalid value (examples: 4.7k, 330, 500m)');
      return;
    }
    if (prop.min !== undefined && parsed < prop.min) {
      setError(`Minimum is ${formatSI(prop.min, prop.unit ?? '')}`);
      return;
    }
    if (prop.max !== undefined && parsed > prop.max) {
      setError(`Maximum is ${formatSI(prop.max, prop.unit ?? '')}`);
      return;
    }
    setError(null);
    onCommit(parsed);
    setDraft(formatSI(parsed, prop.unit ?? ''));
  };

  return (
    <div>
      <label className="block text-[11px] font-medium text-[#6E6A85]">
        {prop.label}
      </label>
      <input
        type="text"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
        }}
        className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono-num text-[12px] text-[#1B1530] transition-colors focus:outline-none ${
          error
            ? 'border-[#E5484D] bg-[#FDF2F2]'
            : 'border-[#E4E0F0] bg-[#F6F5FB] focus:border-[#6C3BE8] focus:bg-white'
        }`}
      />
      {error && <p className="mt-1 text-[11px] text-[#E5484D]">{error}</p>}
    </div>
  );
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  schematic,
  selectedCompIds,
  selectedWireIds,
  solverResult,
  thermalStates,
  onUpdateProp,
  onUpdateMeta,
  onReplaceFailedPart,
  onRotateSelected,
  onFlipSelected,
  onDeleteSelected,
  onSelectComponent,
  onSetWireProbe,
  onOpenMcuDockTab,
}) => {
  const singleComp: ComponentInstance | undefined =
    selectedCompIds.length === 1 && selectedWireIds.length === 0
      ? schematic.components.find((c) => c.id === selectedCompIds[0])
      : undefined;

  const singleWire =
    selectedCompIds.length === 0 && selectedWireIds.length === 1
      ? schematic.wires.find((w) => w.id === selectedWireIds[0])
      : undefined;

  if (singleComp) {
    const def = PARTS_BY_TYPE[singleComp.type];
    const tel = solverResult?.telemetry[singleComp.id];
    const thermal = thermalStates[singleComp.id];
    const opState: OperatingState = singleComp.failed
      ? 'FAILED'
      : tel?.operatingState ?? 'OFF';
    const tone = getStatusTone(opState);

    const ratingItems: { label: string; value: string }[] = [];
    const maxI = Number(singleComp.props.maxCurrent ?? singleComp.props.currentRating ?? def.ratings.maxCurrent ?? 0);
    const maxV = Number(
      singleComp.props.maxReverseVoltage ?? singleComp.props.maxVoltage ?? def.ratings.maxVoltage ?? 0
    );
    const maxP = Number(
      singleComp.props.powerRating ?? singleComp.props.maxPower ?? def.ratings.maxPower ?? 0
    );
    if (maxI > 0) ratingItems.push({ label: 'Max Current', value: formatSI(maxI, 'A') });
    if (maxV > 0) ratingItems.push({ label: 'Max Voltage', value: formatSI(maxV, 'V') });
    if (maxP > 0) ratingItems.push({ label: 'Max Power', value: formatSI(maxP, 'W') });
    if (def.type === 'fuse') {
      ratingItems.push({
        label: 'I²t Energy',
        value: `${Number(singleComp.props.i2tRating ?? 0.05).toFixed(3)} A²s`,
      });
    }
    ratingItems.push({
      label: 'Failure Mode',
      value:
        def.ratings.failureBehavior === 'open'
          ? 'Open circuit'
          : def.ratings.failureBehavior === 'short'
          ? 'Short circuit'
          : 'Protected',
    });

    const healthBars: { label: string; pct: number; show: boolean }[] = [
      { label: 'Current', pct: tel?.currentPct ?? 0, show: maxI > 0 },
      { label: 'Voltage', pct: tel?.voltagePct ?? 0, show: maxV > 0 },
      { label: 'Power', pct: tel?.powerPct ?? 0, show: maxP > 0 },
    ];

    return (
      <aside
        aria-label="Inspector"
        className="panel-surface flex w-[280px] shrink-0 flex-col rounded-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="border-b border-[#E4E0F0] px-3.5 py-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                {def.category}
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-mono-num text-[14px] font-semibold text-[#1B1530]">
                  {singleComp.ref}
                </span>
                <span className="text-[12px] text-[#6E6A85]">{def.name}</span>
              </div>
            </div>
            <span
              className={`rounded-md border px-2 py-0.5 font-mono-num text-[10px] font-semibold ${tone.bg} ${tone.border} ${tone.text}`}
            >
              {opState.replace('_', ' ')}
            </span>
          </div>

          {/* Quick transform buttons */}
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRotateSelected}
              title="Rotate 90° (R)"
              className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:bg-[#EFEAFD] hover:text-[#6C3BE8] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
            >
              <RotateCw className="h-3 w-3" /> Rotate
            </button>
            <button
              type="button"
              onClick={onFlipSelected}
              title="Flip Horizontal (X)"
              className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:bg-[#EFEAFD] hover:text-[#6C3BE8] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
            >
              <FlipHorizontal className="h-3 w-3" /> Flip
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              title="Delete (Del)"
              aria-label="Delete part"
              className="flex items-center justify-center rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2 py-1 text-[#E5484D] hover:bg-[#FDF2F2] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="thin-scroll flex-1 space-y-4 overflow-y-auto p-3.5">
          {/* Failed Part Replacement Banner */}
          {singleComp.failed && (
            <div className="rounded-xl border border-[#E5484D]/40 bg-[#FDF2F2] p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#E5484D]">
                Component Damaged
              </div>
              <p className="mt-1 text-[12px] text-[#1B1530]">
                {singleComp.failureReason ||
                  (def.ratings.failureBehavior === 'short'
                    ? 'Rating exceeded; component is permanently shorted.'
                    : 'Rating exceeded; component is permanently open-circuit.')}
              </p>
              <button
                type="button"
                onClick={() => onReplaceFailedPart(singleComp.id)}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#6C3BE8] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#5B2DD0] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
              >
                <Wrench className="h-3.5 w-3.5" /> Replace part
              </button>
            </div>
          )}

          {/* Properties */}
          {def.props.length > 0 && (
            <section>
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                Parameters
              </h3>
              <div className="mt-2 space-y-2.5">
                {def.props.map((prop) => {
                  const val = singleComp.props[prop.key] ?? prop.defaultValue;
                  if (prop.kind === 'si') {
                    return (
                      <SiPropertyInput
                        key={prop.key}
                        compId={singleComp.id}
                        prop={prop}
                        value={Number(val)}
                        onCommit={(num) => onUpdateProp(singleComp.id, prop.key, num)}
                      />
                    );
                  }
                  if (prop.kind === 'percent') {
                    const num = Number(val);
                    return (
                      <div key={prop.key}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[#6E6A85]">{prop.label}</span>
                          <span className="font-mono-num font-semibold text-[#1B1530]">
                            {Math.round(num)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={prop.min ?? 0}
                          max={prop.max ?? 100}
                          value={num}
                          onChange={(e) =>
                            onUpdateProp(singleComp.id, prop.key, Number(e.target.value))
                          }
                          className="mt-1.5 w-full accent-[#6C3BE8] cursor-pointer"
                        />
                      </div>
                    );
                  }
                  if (prop.kind === 'boolean') {
                    const checked = Boolean(val);
                    return (
                      <div key={prop.key} className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-[#1B1530]">
                          {prop.label}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={() => onUpdateProp(singleComp.id, prop.key, !checked)}
                          className={`rounded-lg border px-3 py-1 font-mono-num text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#6C3BE8] ${
                            checked
                              ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                              : 'border-[#E4E0F0] bg-[#F6F5FB] text-[#6E6A85]'
                          }`}
                        >
                          {checked ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    );
                  }
                  if (prop.kind === 'select') {
                    return (
                      <div key={prop.key}>
                        <label className="block text-[11px] font-medium text-[#6E6A85]">
                          {prop.label}
                        </label>
                        <select
                          value={String(val)}
                          onChange={(e) => onUpdateProp(singleComp.id, prop.key, e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2.5 py-1.5 text-[12px] text-[#1B1530] focus:border-[#6C3BE8] focus:bg-white focus:outline-none"
                        >
                          {prop.options?.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            </section>
          )}

          {/* Live Electrical Telemetry */}
          {singleComp.type !== 'ground' && (
            <section className="border-t border-[#E4E0F0] pt-3">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                Live Measurements
              </h3>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <div className="rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] p-2">
                  <div className="text-[10px] uppercase text-[#6E6A85]">Voltage</div>
                  <div className="mt-0.5 font-mono-num text-[12px] font-semibold text-[#1B1530]">
                    {tel ? formatSIMeter(tel.voltageAcross, 'V') : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] p-2">
                  <div className="text-[10px] uppercase text-[#6E6A85]">Current</div>
                  <div className="mt-0.5 font-mono-num text-[12px] font-semibold text-[#1B1530]">
                    {tel ? formatSIMeter(tel.currentThrough, 'A') : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] p-2">
                  <div className="text-[10px] uppercase text-[#6E6A85]">Power</div>
                  <div className="mt-0.5 font-mono-num text-[12px] font-semibold text-[#1B1530]">
                    {tel ? formatSIMeter(tel.powerDissipated, 'W') : '—'}
                  </div>
                </div>
              </div>

              {/* Transistor Operating Region Readout */}
              {tel?.region && (
                <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#E4E0F0] bg-[#FFFFFF] px-2.5 py-2">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                      Operating Region
                    </div>
                    <div className="mt-0.5 font-mono-num text-[11px] text-[#6E6A85]">
                      {singleComp.type === 'npn_bjt' || singleComp.type === 'pnp_bjt'
                        ? `Vbe=${((singleComp.type === 'npn_bjt' ? 1 : -1) * ((tel.terminalVoltages.base ?? 0) - (tel.terminalVoltages.emitter ?? 0))).toFixed(3)} V`
                        : `Vgs=${((singleComp.type === 'n_mosfet' ? 1 : -1) * ((tel.terminalVoltages.gate ?? 0) - (tel.terminalVoltages.source ?? 0))).toFixed(3)} V`}
                    </div>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                      tel.region === 'SATURATION'
                        ? 'border-[#1FA971]/40 bg-[#EFFAF5] text-[#158457]'
                        : tel.region === 'ACTIVE'
                        ? 'border-[#6C3BE8]/40 bg-[#EFEAFD] text-[#6C3BE8]'
                        : 'border-[#E4E0F0] bg-[#F6F5FB] text-[#6E6A85]'
                    }`}
                  >
                    {tel.region}
                  </span>
                </div>
              )}

              {/* Electromechanical / Digital State Readout */}
              {tel && singleComp.type === 'dc_motor' && tel.motorRpm !== undefined && (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-[#E4E0F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px]">
                  <span className="text-[#6E6A85]">Shaft Speed</span>
                  <span className="font-mono-num font-semibold text-[#1B1530]">
                    {Math.round(tel.motorRpm)} RPM {tel.motorStalled ? '(STALLED)' : ''}
                  </span>
                </div>
              )}
              {tel && singleComp.type === 'relay' && tel.relayClosed !== undefined && (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-[#E4E0F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px]">
                  <span className="text-[#6E6A85]">Contacts</span>
                  <span
                    className={`font-mono-num font-semibold ${
                      tel.relayClosed ? 'text-[#158457]' : 'text-[#6E6A85]'
                    }`}
                  >
                    {tel.relayClosed ? 'ENERGIZED (COM → NO)' : 'IDLE (COM → NC)'}
                  </span>
                </div>
              )}
              {tel && singleComp.type === 'logic_gate' && tel.logicLevel && (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-[#E4E0F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px]">
                  <span className="text-[#6E6A85]">Output Logic</span>
                  <span className="font-mono-num font-semibold text-[#6C3BE8]">
                    {tel.logicLevel}
                  </span>
                </div>
              )}
              {tel && singleComp.type === 'buzzer' && tel.buzzerActive !== undefined && (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-[#E4E0F0] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px]">
                  <span className="text-[#6E6A85]">Acoustic Output</span>
                  <span
                    className={`font-mono-num font-semibold ${
                      tel.buzzerActive ? 'text-[#6C3BE8]' : 'text-[#6E6A85]'
                    }`}
                  >
                    {tel.buzzerActive ? `ACTIVE (${Number(singleComp.props.frequency ?? 2400)} Hz)` : 'SILENT'}
                  </span>
                </div>
              )}

              {(singleComp.type === 'rv32i_mcu' || singleComp.type === 'mcs51_mcu') && (
                <div className="mt-2.5 space-y-2 rounded-xl border border-[#E4E0F0] bg-[#FFFFFF] p-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold uppercase tracking-wider text-[10px] text-[#6E6A85]">
                      MCU Core & Peripherals
                    </span>
                    <span className="font-mono-num font-semibold text-[#6C3BE8]">
                      {tel?.mcu
                        ? `PC 0x${tel.mcu.pc.toString(16).padStart(4, '0').toUpperCase()}`
                        : 'PC 0x0000'}
                    </span>
                  </div>
                  {onOpenMcuDockTab && (
                    <div className="grid grid-cols-4 gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenMcuDockTab('code')}
                        className="rounded-md border border-[#6C3BE8]/30 bg-[#EFEAFD] px-1 py-1 text-[10px] font-semibold text-[#6C3BE8] hover:bg-[#E5DCFC]"
                      >
                        Code
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMcuDockTab('registers')}
                        className="rounded-md border border-[#E4E0F0] bg-[#F6F5FB] px-1 py-1 text-[10px] font-semibold text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
                      >
                        Regs
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMcuDockTab('uart')}
                        className="rounded-md border border-[#E4E0F0] bg-[#F6F5FB] px-1 py-1 text-[10px] font-semibold text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
                      >
                        UART
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMcuDockTab('architecture')}
                        className="rounded-md border border-[#E4E0F0] bg-[#F6F5FB] px-1 py-1 text-[10px] font-semibold text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
                      >
                        Arch
                      </button>
                    </div>
                  )}
                  {tel?.mcu && (
                    <div className="space-y-1 text-[10.5px]">
                      <div className="flex justify-between text-[#6E6A85]">
                        <span>Cycles / State</span>
                        <span className="font-mono-num font-semibold text-[#1B1530]">
                          {tel.mcu.cycles} ·{' '}
                          {tel.mcu.brownOut
                            ? 'BOR'
                            : tel.mcu.sleeping
                            ? 'SLEEP'
                            : tel.mcu.halted
                            ? 'HALT'
                            : 'RUN'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#6E6A85]">
                        <span>ADC0 / ADC1 (10-bit)</span>
                        <span className="font-mono-num text-[#1B1530]">
                          {tel.mcu.adcRaw[0]} / {tel.mcu.adcRaw[1]}
                        </span>
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-1 border-t border-[#E4E0F0] pt-1.5">
                        {Array.from({ length: 8 }, (_, idx) => {
                          const pid = `p${idx}`;
                          const isOut = Boolean((tel.mcu!.gpioDir >> idx) & 1);
                          const isPwm =
                            (idx === 2 && Boolean(tel.mcu!.pwmEnabled & 1)) ||
                            (idx === 3 && Boolean(tel.mcu!.pwmEnabled & 2));
                          const burnt = tel.failedPins?.includes(pid);
                          const iMa = (tel.pinCurrents?.[pid] ?? 0) * 1000;
                          const modeStr = burnt
                            ? 'BURNT'
                            : isPwm
                            ? `PWM ${Math.round(((idx === 2 ? tel.mcu!.pwmDuty[0] : tel.mcu!.pwmDuty[1]) / 255) * 100)}%`
                            : isOut
                            ? ((tel.mcu!.gpioOut >> idx) & 1 ? 'OUT H' : 'OUT L')
                            : 'IN';
                          return (
                            <div
                              key={pid}
                              className={`flex items-center justify-between rounded px-1.5 py-0.5 font-mono-num text-[10px] ${
                                burnt ? 'bg-[#FDF2F2] text-[#E5484D]' : 'bg-[#F6F5FB] text-[#1B1530]'
                              }`}
                            >
                              <span>{singleComp.type === 'mcs51_mcu' ? `P1.${idx}` : `P${idx}`}</span>
                              <span className="text-[9.5px] text-[#6E6A85]">
                                {modeStr} · {iMa >= 0 ? '+' : ''}
                                {iMa.toFixed(1)}mA
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tel && singleComp.type !== 'rv32i_mcu' && singleComp.type !== 'mcs51_mcu' && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#6E6A85]">
                  {def.pins.map((p) => (
                    <span key={p.id} className="font-mono-num">
                      {p.name}: {(tel.terminalVoltages[p.id] ?? 0).toFixed(3)} V
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Health Panel */}
          {singleComp.type !== 'ground' && (
            <section className="border-t border-[#E4E0F0] pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                  Health
                </h3>
                <span className={`font-mono-num text-[10px] font-semibold ${tone.text}`}>
                  {opState}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#6E6A85]">
                {tel?.statusDetail ?? 'Waiting for solver'}
              </p>

              <div className="mt-2.5 space-y-2">
                {healthBars
                  .filter((b) => b.show)
                  .map((bar) => {
                    const clamped = Math.min(100, Math.max(0, bar.pct));
                    return (
                      <div key={bar.label}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#6E6A85]">{bar.label}</span>
                          <span className="font-mono-num font-medium text-[#1B1530]">
                            {bar.pct.toFixed(0)}%
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAFD]">
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{
                              width: `${clamped}%`,
                              backgroundColor: getBarColor(bar.pct),
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}

                {thermal && thermal.energy > 0.01 && !singleComp.failed && (
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#E5484D]">Thermal Stress</span>
                      <span className="font-mono-num font-semibold text-[#E5484D]">
                        {Math.min(100, Math.round(thermal.energy * 100))}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#FDF2F2]">
                      <div
                        className="h-full rounded-full bg-[#E5484D]"
                        style={{ width: `${Math.min(100, thermal.energy * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Datasheet Summary */}
          <section className="border-t border-[#E4E0F0] pt-3">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              Datasheet Summary
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[#6E6A85]">
              {def.description}
            </p>
            <dl className="mt-2 space-y-1">
              {ratingItems.map((item) => (
                <div key={item.label} className="flex items-center justify-between text-[11px]">
                  <dt className="text-[#6E6A85]">{item.label}</dt>
                  <dd className="font-mono-num font-medium text-[#1B1530]">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </aside>
    );
  }

  // Single-wire inspection & scope probe assignment
  if (singleWire) {
    let netName = 'Unconnected';
    let netVoltage: number | undefined;
    if (solverResult?.ok) {
      if (singleWire.from) {
        const k = `${singleWire.from.componentId}.${singleWire.from.pinId}`;
        netName = solverResult.pinNetNames[k] ?? netName;
        netVoltage = solverResult.pinVoltages[k];
      } else if (singleWire.to) {
        const k = `${singleWire.to.componentId}.${singleWire.to.pinId}`;
        netName = solverResult.pinNetNames[k] ?? netName;
        netVoltage = solverResult.pinVoltages[k];
      } else {
        for (const c of schematic.components) {
          const def = PARTS_BY_TYPE[c.type];
          for (const p of def.pins) {
            if (pointHitsWire(getPinWorldPos(c, p), singleWire, 2)) {
              const k = `${c.id}.${p.id}`;
              netName = solverResult.pinNetNames[k] ?? netName;
              netVoltage = solverResult.pinVoltages[k];
              break;
            }
          }
          if (netVoltage !== undefined) break;
        }
      }
    }

    return (
      <aside
        aria-label="Inspector"
        className="panel-surface flex w-[280px] shrink-0 flex-col rounded-2xl overflow-hidden"
      >
        <div className="border-b border-[#E4E0F0] px-3.5 py-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
            Conductor
          </div>
          <div className="mt-0.5 flex items-baseline justify-between">
            <span className="font-mono-num text-[14px] font-semibold text-[#1B1530]">
              Wire · {netName}
            </span>
            <span className="font-mono-num text-[12px] font-semibold text-[#6C3BE8]">
              {netVoltage !== undefined ? `${netVoltage.toFixed(3)} V` : '—'}
            </span>
          </div>
        </div>

        <div className="flex-1 space-y-4 p-3.5">
          {onSetWireProbe && (
            <section>
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                Oscilloscope Probe
              </h3>
              <p className="mt-1 text-[11px] text-[#6E6A85]">
                Attach a virtual oscilloscope channel directly to this wire.
              </p>
              <div className="mt-2.5 grid grid-cols-5 gap-1">
                <button
                  type="button"
                  onClick={() => onSetWireProbe(singleWire.id, undefined)}
                  className={`rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                    !singleWire.probeChannel
                      ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                      : 'border-[#E4E0F0] bg-[#F6F5FB] text-[#6E6A85] hover:text-[#1B1530]'
                  }`}
                >
                  Off
                </button>
                {([1, 2, 3, 4] as ScopeChannelId[]).map((ch) => {
                  const active = singleWire.probeChannel === ch;
                  const color = SCOPE_CHANNEL_COLORS[ch];
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => onSetWireProbe(singleWire.id, active ? undefined : ch)}
                      className="rounded-lg border py-1.5 font-mono-num text-[11px] font-semibold transition-colors"
                      style={
                        active
                          ? { backgroundColor: color, borderColor: color, color: '#FFFFFF' }
                          : { backgroundColor: '#F6F5FB', borderColor: '#E4E0F0', color }
                      }
                    >
                      CH{ch}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <div className="border-t border-[#E4E0F0] pt-3">
            <button
              type="button"
              onClick={onDeleteSelected}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5484D]/35 bg-[#FDF2F2] px-3 py-1.5 text-[12px] font-medium text-[#E5484D] hover:bg-[#FCE5E5]"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Wire (Del)
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // Multi-selection view
  if (selectedCompIds.length > 1 || selectedWireIds.length > 0) {
    return (
      <aside
        aria-label="Inspector"
        className="panel-surface flex w-[280px] shrink-0 flex-col rounded-2xl p-3.5"
      >
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
          Selection
        </div>
        <div className="mt-1 text-[13px] font-semibold text-[#1B1530]">
          {selectedCompIds.length} part{selectedCompIds.length === 1 ? '' : 's'} ·{' '}
          {selectedWireIds.length} wire{selectedWireIds.length === 1 ? '' : 's'}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          {selectedCompIds.length > 0 && (
            <button
              type="button"
              onClick={onRotateSelected}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-3 py-1.5 text-[12px] font-medium text-[#1B1530] hover:bg-[#EFEAFD] hover:text-[#6C3BE8]"
            >
              <RotateCw className="h-3.5 w-3.5" /> Rotate Selected (R)
            </button>
          )}
          <button
            type="button"
            onClick={onDeleteSelected}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E5484D]/35 bg-[#FDF2F2] px-3 py-1.5 text-[12px] font-medium text-[#E5484D] hover:bg-[#FCE5E5]"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Selected (Del)
          </button>
        </div>
      </aside>
    );
  }

  // Circuit-level overview (nothing selected)
  const failedCount = schematic.components.filter((c) => c.failed).length;
  const warnings = solverResult?.diagnostics ?? [];

  return (
    <aside
      aria-label="Inspector"
      className="panel-surface flex w-[280px] shrink-0 flex-col rounded-2xl overflow-hidden"
    >
      <div className="border-b border-[#E4E0F0] px-3.5 py-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
          Circuit Overview
        </div>
        <h2 className="mt-0.5 truncate text-[13px] font-semibold text-[#1B1530]">
          {schematic.name}
        </h2>
      </div>

      <div className="thin-scroll flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* Project metadata */}
        <section className="space-y-2">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6A85]">
              Project Name
            </label>
            <input
              type="text"
              value={schematic.name}
              onChange={(e) => onUpdateMeta(e.target.value, schematic.studentName ?? '')}
              className="mt-1 w-full rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2.5 py-1.5 text-[12px] text-[#1B1530] focus:border-[#6C3BE8] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6A85]">
              Student Name
            </label>
            <input
              type="text"
              value={schematic.studentName ?? ''}
              placeholder="For PNG / SVG title strip"
              onChange={(e) => onUpdateMeta(schematic.name, e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2.5 py-1.5 text-[12px] text-[#1B1530] placeholder-[#6E6A85]/70 focus:border-[#6C3BE8] focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        {/* Circuit metrics */}
        <section className="border-t border-[#E4E0F0] pt-3">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
            Statistics
          </h3>
          <dl className="mt-2 space-y-1.5 text-[12px]">
            <div className="flex items-center justify-between">
              <dt className="text-[#6E6A85]">Parts</dt>
              <dd className="font-mono-num font-medium text-[#1B1530]">
                {schematic.components.length}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#6E6A85]">Wires</dt>
              <dd className="font-mono-num font-medium text-[#1B1530]">
                {schematic.wires.length}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#6E6A85]">Electrical Nets</dt>
              <dd className="font-mono-num font-medium text-[#1B1530]">
                {solverResult?.nets.length ?? 0}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#6E6A85]">Total Supply Current</dt>
              <dd className="font-mono-num font-medium text-[#1B1530]">
                {solverResult?.ok ? formatSIMeter(solverResult.totalSupplyCurrent, 'A') : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#6E6A85]">Total Power</dt>
              <dd className="font-mono-num font-medium text-[#1B1530]">
                {solverResult?.ok ? formatSIMeter(solverResult.totalPowerDissipated, 'W') : '—'}
              </dd>
            </div>
            {failedCount > 0 && (
              <div className="flex items-center justify-between">
                <dt className="text-[#E5484D]">Failed Parts</dt>
                <dd className="font-mono-num font-semibold text-[#E5484D]">{failedCount}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Diagnostics / Warnings */}
        <section className="border-t border-[#E4E0F0] pt-3">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
            Circuit Checks
          </h3>
          {warnings.length === 0 ? (
            <p className="mt-1.5 text-[12px] text-[#158457]">
              {schematic.components.length === 0
                ? 'Canvas empty. Place parts from the palette.'
                : 'No topology errors or unconnected warnings.'}
            </p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {warnings.map((d, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (d.componentIds && d.componentIds.length > 0) {
                      onSelectComponent(d.componentIds[0]);
                    }
                  }}
                  className={`w-full rounded-lg border p-2 text-left text-[11px] transition-colors ${
                    d.severity === 'error'
                      ? 'border-[#E5484D]/40 bg-[#FDF2F2] text-[#1B1530]'
                      : 'border-[#E8A317]/40 bg-[#FEF9EC] text-[#1B1530]'
                  }`}
                >
                  <span
                    className={`mr-1.5 font-semibold uppercase ${
                      d.severity === 'error' ? 'text-[#E5484D]' : 'text-[#B57B0A]'
                    }`}
                  >
                    {d.severity}
                  </span>
                  <span>{d.message}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
