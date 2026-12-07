import type { McuSnapshot } from '../cpu/types';
import type { ScopeBufferData } from '../components/ScopePanel';
import { PARTS_BY_TYPE, SCOPE_CHANNEL_COLORS } from '../solver/partsCatalog';
import { computeMeasurements } from '../solver/scopeMath';
import type {
  CircuitSchematic,
  ComponentInstance,
  ProbeTarget,
  ScopeChannelId,
  SolverResult,
  ThermalPartState,
} from '../solver/types';
import { formatSI } from '../solver/units';

export type DashboardWidgetId =
  | 'gauges'
  | 'health'
  | 'mcuWatch'
  | 'scopeSnapshot'
  | 'logicSnapshot'
  | 'archStats';

export interface DashboardWidgetDef {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultEnabled: boolean;
}

export const DASHBOARD_WIDGET_DEFS: DashboardWidgetDef[] = [
  {
    id: 'gauges',
    title: 'Voltage & Current Gauges',
    description: 'Live voltage, current, power, and rating load meters for active parts.',
    defaultEnabled: true,
  },
  {
    id: 'health',
    title: 'Health Summary',
    description: 'Component OK, warning, underdriven, overloaded, failed, and thermal status.',
    defaultEnabled: true,
  },
  {
    id: 'mcuWatch',
    title: 'MCU Register Watch',
    description: 'PC, cycles, GPIO state, flags, and key register watch for active MCU.',
    defaultEnabled: true,
  },
  {
    id: 'scopeSnapshot',
    title: 'Scope Snapshot',
    description: 'Live oscilloscope waveform preview with channel Vpp / Vrms / frequency.',
    defaultEnabled: true,
  },
  {
    id: 'logicSnapshot',
    title: 'Logic Snapshot',
    description: '4-channel digital logic timing preview with CMOS thresholds and edge counts.',
    defaultEnabled: true,
  },
  {
    id: 'archStats',
    title: 'Architecture Stats',
    description: 'RISC vs CISC instruction count, code size, clock cycles, and CPI summary.',
    defaultEnabled: true,
  },
];

export interface GaugeMetric {
  componentId: string;
  ref: string;
  partName: string;
  voltageV: number;
  currentA: number;
  powerW: number;
  ratingPct: number;
  state: string;
}

export interface HealthSummaryData {
  totalParts: number;
  okCount: number;
  warningCount: number;
  underdrivenCount: number;
  overloadedCount: number;
  failedCount: number;
  failedPinCount: number;
  maxThermalRatio: number;
  hottestRef: string | null;
  statusLabel: 'Nominal' | 'Caution' | 'Faulted' | 'Empty';
  faultItems: { ref: string; reason: string }[];
}

export interface PartTableRow {
  ref: string;
  partName: string;
  spec: string;
  ratings: string;
  status: string;
}

export interface MeasuredResultRow {
  ref: string;
  partName: string;
  voltage: string;
  current: string;
  power: string;
  usagePct: string;
  thermal: string;
  state: string;
}

export interface ScopeChannelSummary {
  channel: ScopeChannelId;
  label: string;
  color: string;
  minV: number;
  maxV: number;
  vppV: number;
  vrmsV: number;
  freqHz: number | null;
  dutyPct: number | null;
}

export interface ScopeSnapshotSummary {
  channels: ScopeChannelSummary[];
  tStartSec: number;
  tEndSec: number;
  sampleCount: number;
}

export interface LogicChannelSummary {
  channel: ScopeChannelId;
  label: string;
  color: string;
  level: '0' | '1' | 'X';
  risingEdges: number;
  fallingEdges: number;
}

export interface LogicSnapshotSummary {
  channels: LogicChannelSummary[];
  vil: number;
  vih: number;
  busHex: string;
  tStartSec: number;
  tEndSec: number;
}

export function formatComponentSpec(comp: ComponentInstance): string {
  const p = comp.props;
  switch (comp.type) {
    case 'resistor':
      return formatSI(Number(p.resistance ?? 1000), 'Ω');
    case 'capacitor':
      return `${formatSI(Number(p.capacitance ?? 1e-6), 'F')} (${String(p.kind ?? 'ceramic')})`;
    case 'inductor':
      return formatSI(Number(p.inductance ?? 1e-3), 'H');
    case 'battery':
      return `${formatSI(Number(p.voltage ?? 5), 'V')} DC`;
    case 'bench_supply':
      return `${formatSI(Number(p.voltage ?? 5), 'V')} (${formatSI(Number(p.currentLimit ?? 1), 'A')} lim)`;
    case 'function_gen':
      return `${formatSI(Number(p.amplitude ?? 5), 'V')}pk @ ${formatSI(Number(p.frequency ?? 100), 'Hz')}`;
    case 'potentiometer':
      return `${formatSI(Number(p.resistance ?? 10000), 'Ω')} @ ${Number(p.wiper ?? 50)}%`;
    case 'led':
      return `${String(p.color ?? 'red').toUpperCase()} LED`;
    case 'signal_diode':
    case 'rectifier_diode':
      return comp.type === 'rectifier_diode' ? 'Rectifier Diode' : 'Signal Diode';
    case 'zener_diode':
      return `Vz=${formatSI(Number(p.zenerVoltage ?? 5.1), 'V')}`;
    case 'npn_bjt':
    case 'pnp_bjt':
      return `β=${Number(p.beta ?? 100)}`;
    case 'n_mosfet':
    case 'p_mosfet':
      return `Vth=${Number(p.vth ?? 2)}V`;
    case 'op_amp':
      return `Aol=${formatSI(Number(p.gain ?? 100000), '')}`;
    case 'fuse':
      return `${formatSI(Number(p.currentRating ?? 0.5), 'A')} · I²t=${Number(p.i2tRating ?? 0.05)}`;
    case 'dc_motor':
      return `${formatSI(Number(p.nominalVoltage ?? 6), 'V')}, Ke=${Number(p.ke ?? 0.015)}`;
    case 'buzzer':
      return `${Number(p.frequency ?? 2400)} Hz`;
    case 'relay':
      return `Vpull=${Number(p.pullInVoltage ?? 3.5)}V`;
    case 'logic_gate':
      return `${String(p.gateType ?? 'AND')} (${p.logicFamily === 'cmos_3v3' ? '3.3V' : '5V'})`;
    case 'rv32i_mcu':
      return `RV32I @ ${formatSI(Number(p.clockHz ?? 1000), 'Hz')}`;
    case 'mcs51_mcu':
      return `8051 @ ${formatSI(Number(p.clockHz ?? 1000), 'Hz')}`;
    case 'spst_switch':
      return Boolean(p.closed) ? 'Closed' : 'Open';
    case 'push_button':
      return Boolean(p.closed) ? 'Pressed' : 'Released';
    case 'voltmeter':
      return 'Ideal Voltmeter';
    case 'ammeter':
      return 'Ideal Ammeter';
    case 'scope_probe':
      return `CH${Number(p.channel ?? 1)}`;
    case 'ground':
      return '0 V Reference';
    default:
      return comp.type;
  }
}

export function formatComponentRatings(comp: ComponentInstance): string {
  const p = comp.props;
  const parts: string[] = [];
  if (p.maxVoltage !== undefined) parts.push(`Vmax ${formatSI(Number(p.maxVoltage), 'V')}`);
  if (p.maxReverseVoltage !== undefined) parts.push(`PIV ${formatSI(Number(p.maxReverseVoltage), 'V')}`);
  if (p.maxCurrent !== undefined) parts.push(`Imax ${formatSI(Number(p.maxCurrent), 'A')}`);
  if (p.currentRating !== undefined) parts.push(`Irat ${formatSI(Number(p.currentRating), 'A')}`);
  if (p.powerRating !== undefined) parts.push(`Pmax ${formatSI(Number(p.powerRating), 'W')}`);
  if (p.maxPower !== undefined) parts.push(`Pmax ${formatSI(Number(p.maxPower), 'W')}`);
  if (p.i2tRating !== undefined) parts.push(`I²t ${Number(p.i2tRating)} A²s`);
  if (p.maxPinCurrent !== undefined) parts.push(`Ipin ${formatSI(Number(p.maxPinCurrent), 'A')}`);
  return parts.length > 0 ? parts.join(', ') : '—';
}

export function computeGaugeMetrics(
  schematic: CircuitSchematic,
  solverResult: SolverResult | null
): GaugeMetric[] {
  const out: GaugeMetric[] = [];
  for (const c of schematic.components) {
    if (c.type === 'ground' || c.type === 'scope_probe') continue;
    const def = PARTS_BY_TYPE[c.type];
    const tel = solverResult?.telemetry[c.id];
    const voltageV = tel?.voltageAcross ?? 0;
    const currentA = tel?.currentThrough ?? 0;
    const powerW = tel?.powerDissipated ?? Math.abs(voltageV * currentA);
    const ratingPct = tel
      ? Math.max(tel.currentPct ?? 0, tel.voltagePct ?? 0, tel.powerPct ?? 0)
      : 0;
    const state = c.failed ? 'FAILED' : tel?.operatingState ?? 'OFF';
    out.push({
      componentId: c.id,
      ref: c.ref,
      partName: def?.name ?? c.type,
      voltageV: Number.isFinite(voltageV) ? voltageV : 0,
      currentA: Number.isFinite(currentA) ? currentA : 0,
      powerW: Number.isFinite(powerW) ? powerW : 0,
      ratingPct: Number.isFinite(ratingPct) ? ratingPct : 0,
      state,
    });
  }
  // Sort stressed / active parts first, keeping deterministic tie-break by ref
  return out.sort((a, b) => {
    const scoreA = (a.state === 'FAILED' ? 10_000 : 0) + a.ratingPct + Math.abs(a.powerW) * 100;
    const scoreB = (b.state === 'FAILED' ? 10_000 : 0) + b.ratingPct + Math.abs(b.powerW) * 100;
    if (Math.abs(scoreB - scoreA) > 1e-6) return scoreB - scoreA;
    return a.ref.localeCompare(b.ref);
  });
}

export function computeHealthSummary(
  schematic: CircuitSchematic,
  solverResult: SolverResult | null,
  thermalStates: Record<string, ThermalPartState>
): HealthSummaryData {
  if (schematic.components.length === 0) {
    return {
      totalParts: 0,
      okCount: 0,
      warningCount: 0,
      underdrivenCount: 0,
      overloadedCount: 0,
      failedCount: 0,
      failedPinCount: 0,
      maxThermalRatio: 0,
      hottestRef: null,
      statusLabel: 'Empty',
      faultItems: [],
    };
  }

  let okCount = 0;
  let warningCount = 0;
  let underdrivenCount = 0;
  let overloadedCount = 0;
  let failedCount = 0;
  let failedPinCount = 0;
  let maxThermalRatio = 0;
  let hottestRef: string | null = null;
  const faultItems: { ref: string; reason: string }[] = [];

  for (const c of schematic.components) {
    const tel = solverResult?.telemetry[c.id];
    const th = thermalStates[c.id];
    const ratio = th?.energy ?? 0;
    if (ratio > maxThermalRatio) {
      maxThermalRatio = ratio;
      hottestRef = c.ref;
    }

    const pinFailures = tel?.failedPins?.length ?? 0;
    failedPinCount += pinFailures;

    if (c.failed || tel?.operatingState === 'FAILED') {
      failedCount++;
      faultItems.push({
        ref: c.ref,
        reason: c.failureReason ?? tel?.statusDetail ?? 'Component failed',
      });
    } else if (tel?.operatingState === 'OVERLOADED') {
      overloadedCount++;
      faultItems.push({
        ref: c.ref,
        reason: tel.statusDetail || 'Exceeding rated stress',
      });
    } else if (tel?.operatingState === 'CC_MODE') {
      warningCount++;
    } else if (tel?.operatingState === 'UNDERDRIVEN') {
      underdrivenCount++;
    } else {
      okCount++;
    }

    if (pinFailures > 0) {
      faultItems.push({
        ref: c.ref,
        reason: `Burned pin(s): ${tel!.failedPins!.map((p) => p.toUpperCase()).join(', ')}`,
      });
    }
  }

  const statusLabel: HealthSummaryData['statusLabel'] =
    failedCount > 0 || failedPinCount > 0 || overloadedCount > 0
      ? 'Faulted'
      : warningCount > 0 || underdrivenCount > 0 || maxThermalRatio > 0.7
      ? 'Caution'
      : 'Nominal';

  return {
    totalParts: schematic.components.length,
    okCount,
    warningCount,
    underdrivenCount,
    overloadedCount,
    failedCount,
    failedPinCount,
    maxThermalRatio,
    hottestRef,
    statusLabel,
    faultItems,
  };
}

export function computePartsAndMeasurements(
  schematic: CircuitSchematic,
  solverResult: SolverResult | null,
  thermalStates: Record<string, ThermalPartState>
): { partsRows: PartTableRow[]; measuredRows: MeasuredResultRow[] } {
  const partsRows: PartTableRow[] = [];
  const measuredRows: MeasuredResultRow[] = [];

  for (const c of schematic.components) {
    const def = PARTS_BY_TYPE[c.type];
    const partName = def?.name ?? c.type;
    const tel = solverResult?.telemetry[c.id];
    const th = thermalStates[c.id];
    const state = c.failed ? 'FAILED' : tel?.operatingState ?? 'OFF';

    partsRows.push({
      ref: c.ref,
      partName,
      spec: formatComponentSpec(c),
      ratings: formatComponentRatings(c),
      status: state,
    });

    if (c.type === 'ground') continue;

    const vStr = tel && Number.isFinite(tel.voltageAcross) ? formatSI(tel.voltageAcross, 'V') : '—';
    const iStr = tel && Number.isFinite(tel.currentThrough) ? formatSI(tel.currentThrough, 'A') : '—';
    const pStr = tel && Number.isFinite(tel.powerDissipated) ? formatSI(tel.powerDissipated, 'W') : '—';
    const maxPct = tel ? Math.max(tel.currentPct ?? 0, tel.voltagePct ?? 0, tel.powerPct ?? 0) : NaN;
    const usageStr = tel && Number.isFinite(maxPct) ? `${maxPct.toFixed(1)}%` : '—';
    const thermStr = th ? `${(th.energy * 100).toFixed(0)}%` : '0%';

    measuredRows.push({
      ref: c.ref,
      partName,
      voltage: vStr,
      current: iStr,
      power: pStr,
      usagePct: usageStr,
      thermal: thermStr,
      state,
    });
  }

  return { partsRows, measuredRows };
}

export function computeScopeSummary(
  scopeData: ScopeBufferData,
  probeTargets: ProbeTarget[],
  windowSec = 0.02
): ScopeSnapshotSummary {
  const times = scopeData.times;
  if (times.length === 0) {
    return { channels: [], tStartSec: 0, tEndSec: windowSec, sampleCount: 0 };
  }
  const tEndSec = times[times.length - 1];
  const tStartSec = Math.max(times[0], tEndSec - windowSec);
  const channels: ScopeChannelSummary[] = [];

  for (const target of probeTargets) {
    const arr = scopeData.ch[target.channel - 1];
    const m = computeMeasurements(times, arr, tStartSec, tEndSec);
    if (!m) {
      channels.push({
        channel: target.channel,
        label: target.label,
        color: SCOPE_CHANNEL_COLORS[target.channel],
        minV: 0,
        maxV: 0,
        vppV: 0,
        vrmsV: 0,
        freqHz: null,
        dutyPct: null,
      });
    } else {
      channels.push({
        channel: target.channel,
        label: target.label,
        color: SCOPE_CHANNEL_COLORS[target.channel],
        minV: m.min,
        maxV: m.max,
        vppV: m.peakToPeak,
        vrmsV: m.rms,
        freqHz: m.frequencyHz,
        dutyPct: m.dutyCyclePct,
      });
    }
  }

  return {
    channels,
    tStartSec,
    tEndSec,
    sampleCount: times.length,
  };
}

export function computeLogicSummary(
  scopeData: ScopeBufferData,
  probeTargets: ProbeTarget[],
  vil = 1.5,
  vih = 3.5,
  windowSec = 0.02
): LogicSnapshotSummary {
  const times = scopeData.times;
  if (times.length === 0) {
    return { channels: [], vil, vih, busHex: '--', tStartSec: 0, tEndSec: windowSec };
  }
  const tEndSec = times[times.length - 1];
  const tStartSec = Math.max(times[0], tEndSec - windowSec);

  const classify = (v: number): '0' | '1' | 'X' => {
    if (!Number.isFinite(v)) return 'X';
    if (v >= vih) return '1';
    if (v <= vil) return '0';
    return 'X';
  };

  const levelMap: Record<ScopeChannelId, '0' | '1' | 'X'> = { 1: 'X', 2: 'X', 3: 'X', 4: 'X' };
  const channels: LogicChannelSummary[] = [];

  for (const target of probeTargets) {
    const arr = scopeData.ch[target.channel - 1];
    const lastBit = arr.length > 0 ? classify(arr[arr.length - 1]) : 'X';
    levelMap[target.channel] = lastBit;

    let risingEdges = 0;
    let fallingEdges = 0;
    let prev: '0' | '1' | null = null;
    for (let i = 0; i < times.length; i++) {
      if (times[i] < tStartSec || times[i] > tEndSec) continue;
      const b = classify(arr[i]);
      if (b === '0' || b === '1') {
        if (prev === '0' && b === '1') risingEdges++;
        else if (prev === '1' && b === '0') fallingEdges++;
        prev = b;
      }
    }

    channels.push({
      channel: target.channel,
      label: target.label,
      color: SCOPE_CHANNEL_COLORS[target.channel],
      level: lastBit,
      risingEdges,
      fallingEdges,
    });
  }

  let busVal = 0;
  let busValid = channels.length > 0;
  for (const ch of channels) {
    if (ch.level === 'X') {
      busValid = false;
      break;
    }
    if (ch.level === '1') busVal |= 1 << (ch.channel - 1);
  }
  const busHex = busValid ? `0x${busVal.toString(16).toUpperCase()}` : '--';

  return { channels, vil, vih, busHex, tStartSec, tEndSec };
}

export function extractWatchRegisters(snapshot?: McuSnapshot) {
  if (!snapshot) return [];
  if (snapshot.arch === 'mcs51') {
    return snapshot.registers.slice(0, 9); // A, B, PSW, SP, DPTR, R0..R3
  }
  // Key RV32I registers: pc handled separately, pick ra(1), sp(2), t0(5), t1(6), t2(7), s0(8), a0(10), a1(11), t3(28)
  const preferred = new Set(['ra', 'sp', 't0', 't1', 't2', 's0', 'a0', 'a1', 't3']);
  return snapshot.registers.filter((r) => preferred.has(r.alias ?? r.name) || Boolean(r.changed)).slice(0, 10);
}
