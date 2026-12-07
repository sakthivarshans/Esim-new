import { assembleMcs51 } from '../cpu/mcs51Assembler';
import { Mcs51Core } from '../cpu/mcs51Core';
import { assembleRv32i } from '../cpu/rv32iAssembler';
import { Rv32iCore } from '../cpu/rv32iCore';
import type { AssembleResult, McuArch, McuPinTarget, McuSnapshot } from '../cpu/types';
import {
  buildNetGraph,
  evalFunctionGenVoltage,
  getCompNet,
  type McuDcOverride,
  type NetGraph,
  R_AMMETER,
  R_BENCH_SENSE,
  R_FUSE_INTACT,
  R_SWITCH_CLOSED,
  R_VOLTMETER,
  runPreChecks,
  solveDC,
  solveLinearSystemInPlace,
} from './dcSolver';
import {
  buildTransistorDetail,
  evalBjt,
  evalDiodeCurrent,
  evalLogicGate,
  evalMosfet,
  fetlim,
  finalizeMotorTelemetry,
  getDiodeModelParams,
  getMotorParams,
  GMIN_DEFAULT,
  pnjlim,
  R_OPEN,
  R_SHORT_FAIL,
  VT,
} from './deviceModels';
import { LED_MODELS, PARTS_BY_TYPE } from './partsCatalog';
import { stepThermalModel } from './thermalModel';
import type {
  CircuitSchematic,
  ComponentInstance,
  DiagnosticMessage,
  FailureModeSetting,
  LedColor,
  LogicFamily,
  LogicGateKind,
  OperatingState,
  PartTelemetry,
  ProbeTarget,
  ScopeChannelId,
  SimEvent,
  SolverResult,
  ThermalPartState,
  TransistorRegion,
  WireInstance,
} from './types';

export interface McuRuntimeState {
  arch: McuArch;
  core: Rv32iCore | Mcs51Core;
  programText: string;
  assembleResult: AssembleResult;
  subCycleRemainder: number;
  failedPins: Set<string>;
  pinThermalEnergy: Record<string, number>;
  pinWarnedOverload: Record<string, boolean>;
  pinTargets: McuPinTarget[];
}

export interface TransientState {
  simTimeSec: number;
  dt: number;
  capVoltages: Record<string, number>;
  capCurrents: Record<string, number>;
  indCurrents: Record<string, number>;
  indVoltages: Record<string, number>;
  motorOmega: Record<string, number>;
  motorCurrent: Record<string, number>;
  motorVoltage: Record<string, number>;
  motorAngleDeg: Record<string, number>;
  motorStalled: Record<string, boolean>;
  relayClosed: Record<string, boolean>;
  prevSwitchStates: Record<string, boolean>;
  prevFgSigns: Record<string, boolean>;
  beStepsRemaining: number;
  thermalStates: Record<string, ThermalPartState>;
  prevNetVoltages: Record<number, number>;
  diodeIntVoltages: Record<string, number>;
  mcuStates: Record<string, McuRuntimeState>;
  cachedTopoKey?: string;
  cachedGraph?: NetGraph;
  cachedPreKey?: string;
  cachedPreDiags?: DiagnosticMessage[];
  cachedWireById?: Map<string, WireInstance>;
}

let mcuEventSeq = 1;
function nextMcuEventId(): string {
  return `mcuevt_${Date.now()}_${mcuEventSeq++}`;
}

function isMcuComponent(comp: ComponentInstance): boolean {
  return comp.type === 'rv32i_mcu' || comp.type === 'mcs51_mcu';
}

function createMcuRuntime(comp: ComponentInstance, programOverride?: string): McuRuntimeState {
  const arch: McuArch = comp.type === 'mcs51_mcu' ? 'mcs51' : 'rv32i';
  const programText = programOverride ?? String(comp.props.program ?? '');
  const assembleResult = arch === 'mcs51' ? assembleMcs51(programText) : assembleRv32i(programText);
  const core = arch === 'mcs51' ? new Mcs51Core() : new Rv32iCore();
  if (assembleResult.ok) {
    core.loadProgram(assembleResult);
  } else {
    core.reset();
    core.halted = true;
  }
  const failedPins = new Set<string>();
  return {
    arch,
    core,
    programText,
    assembleResult,
    subCycleRemainder: 0,
    failedPins,
    pinThermalEnergy: {},
    pinWarnedOverload: {},
    pinTargets: core.getPinTargets(failedPins),
  };
}

function syncMcuRuntime(comp: ComponentInstance, state: TransientState): McuRuntimeState {
  const existing = state.mcuStates[comp.id];
  const prog = String(comp.props.program ?? '');
  const expectedArch: McuArch = comp.type === 'mcs51_mcu' ? 'mcs51' : 'rv32i';
  if (!existing || existing.arch !== expectedArch || existing.programText !== prog) {
    const rt = createMcuRuntime(comp, prog);
    state.mcuStates[comp.id] = rt;
    return rt;
  }
  return existing;
}

export function buildMcuOverridesFromState(
  schematic: CircuitSchematic,
  state: TransientState
): Record<string, McuDcOverride> {
  const out: Record<string, McuDcOverride> = {};
  for (const c of schematic.components) {
    if (!isMcuComponent(c)) continue;
    const rt = syncMcuRuntime(c, state);
    out[c.id] = {
      pinTargets: rt.pinTargets,
      failedPins: rt.failedPins,
      sleeping: rt.core.sleeping,
      gpioPu: rt.core instanceof Rv32iCore ? rt.core.gpioPu : 0,
      snapshot: rt.core.getSnapshot(),
    };
  }
  return out;
}

export function getMcuSnapshotFromState(
  schematic: CircuitSchematic,
  state: TransientState,
  componentId: string
): McuSnapshot | undefined {
  const comp = schematic.components.find((c) => c.id === componentId);
  if (!comp || !isMcuComponent(comp)) return undefined;
  const rt = syncMcuRuntime(comp, state);
  return rt.core.getSnapshot();
}

export function loadMcuProgramInState(
  schematic: CircuitSchematic,
  state: TransientState,
  componentId: string,
  program: string
): { assembleResult?: AssembleResult; snapshot?: McuSnapshot; solverResult: SolverResult } {
  const comp = schematic.components.find((c) => c.id === componentId);
  if (!comp || !isMcuComponent(comp)) {
    return { solverResult: solveDC(schematic, buildMcuOverridesFromState(schematic, state)) };
  }
  const rt = createMcuRuntime(comp, program);
  state.mcuStates[comp.id] = rt;
  const solverResult = solveDC(schematic, buildMcuOverridesFromState(schematic, state));
  if (solverResult.ok) {
    const termV = solverResult.telemetry[comp.id]?.terminalVoltages ?? {};
    const vGnd = termV.gnd ?? 0;
    const vVcc = (termV.vcc ?? 0) - vGnd;
    const vBor = Math.max(0.5, Number(comp.props.vBrownOut ?? 2.7));
    const vTh = Math.max(0.8, vVcc * 0.5);
    const pinInputs = Array.from({ length: 8 }, (_, idx) => ((termV[`p${idx}`] ?? 0) - vGnd) >= vTh);
    const adcVolts: [number, number] = [(termV.a0 ?? 0) - vGnd, (termV.a1 ?? 0) - vGnd];
    rt.core.setPowerAndInputs(vVcc, vBor, pinInputs, adcVolts);
    rt.pinTargets = rt.core.getPinTargets(rt.failedPins);
  }
  const finalRes = solveDC(schematic, buildMcuOverridesFromState(schematic, state));
  return {
    assembleResult: rt.assembleResult,
    snapshot: rt.core.getSnapshot(),
    solverResult: finalRes,
  };
}

export function resetMcuInState(
  schematic: CircuitSchematic,
  state: TransientState,
  componentId: string
): { snapshot?: McuSnapshot; solverResult: SolverResult } {
  const comp = schematic.components.find((c) => c.id === componentId);
  if (comp && isMcuComponent(comp)) {
    const rt = syncMcuRuntime(comp, state);
    rt.core.reset();
    if (!rt.assembleResult.ok) rt.core.halted = true;
    rt.subCycleRemainder = 0;
    rt.pinTargets = rt.core.getPinTargets(rt.failedPins);
  }
  const solverResult = solveDC(schematic, buildMcuOverridesFromState(schematic, state));
  const rt = state.mcuStates[componentId];
  return { snapshot: rt?.core.getSnapshot(), solverResult };
}

export function stepMcuInstructionOnce(
  schematic: CircuitSchematic,
  state: TransientState,
  componentId: string
): { snapshot?: McuSnapshot; solverResult: SolverResult } {
  const comp = schematic.components.find((c) => c.id === componentId);
  if (!comp || !isMcuComponent(comp)) {
    return { solverResult: solveDC(schematic, buildMcuOverridesFromState(schematic, state)) };
  }
  const rt = syncMcuRuntime(comp, state);
  const preRes = solveDC(schematic, buildMcuOverridesFromState(schematic, state));
  if (preRes.ok) {
    const termV = preRes.telemetry[comp.id]?.terminalVoltages ?? {};
    const vGnd = termV.gnd ?? 0;
    const vVcc = (termV.vcc ?? 0) - vGnd;
    const vBor = Math.max(0.5, Number(comp.props.vBrownOut ?? 2.7));
    const vTh = Math.max(0.8, vVcc * 0.5);
    const pinInputs = Array.from({ length: 8 }, (_, idx) => ((termV[`p${idx}`] ?? 0) - vGnd) >= vTh);
    const adcVolts: [number, number] = [(termV.a0 ?? 0) - vGnd, (termV.a1 ?? 0) - vGnd];
    rt.core.setPowerAndInputs(vVcc, vBor, pinInputs, adcVolts);
  }
  if (!comp.failed) {
    rt.core.stepInstruction();
  }
  rt.pinTargets = rt.core.getPinTargets(rt.failedPins);
  const postRes = solveDC(schematic, buildMcuOverridesFromState(schematic, state));
  return {
    snapshot: rt.core.getSnapshot(),
    solverResult: postRes,
  };
}

export function pushMcuUartRxInState(
  schematic: CircuitSchematic,
  state: TransientState,
  componentId: string,
  text: string
): McuSnapshot | undefined {
  const comp = schematic.components.find((c) => c.id === componentId);
  if (!comp || !isMcuComponent(comp)) return undefined;
  const rt = syncMcuRuntime(comp, state);
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    bytes.push(text.charCodeAt(i) & 0xff);
  }
  rt.core.pushUartRx(bytes);
  return rt.core.getSnapshot();
}

export function createInitialTransientState(schematic: CircuitSchematic): TransientState {
  const capVoltages: Record<string, number> = {};
  const capCurrents: Record<string, number> = {};
  const indCurrents: Record<string, number> = {};
  const indVoltages: Record<string, number> = {};
  const motorOmega: Record<string, number> = {};
  const motorCurrent: Record<string, number> = {};
  const motorVoltage: Record<string, number> = {};
  const motorAngleDeg: Record<string, number> = {};
  const motorStalled: Record<string, boolean> = {};
  const relayClosed: Record<string, boolean> = {};
  const prevSwitchStates: Record<string, boolean> = {};
  const prevFgSigns: Record<string, boolean> = {};
  const mcuStates: Record<string, McuRuntimeState> = {};

  for (const c of schematic.components) {
    if (c.type === 'capacitor') {
      capVoltages[c.id] = Number(c.props.initialVoltage ?? 0);
      capCurrents[c.id] = 0;
    } else if (c.type === 'inductor') {
      indCurrents[c.id] = Number(c.props.initialCurrent ?? 0);
      indVoltages[c.id] = 0;
    } else if (c.type === 'dc_motor') {
      motorOmega[c.id] = 0;
      motorCurrent[c.id] = 0;
      motorVoltage[c.id] = 0;
      motorAngleDeg[c.id] = 0;
      motorStalled[c.id] = false;
    } else if (c.type === 'relay') {
      relayClosed[c.id] = false;
    } else if (c.type === 'spst_switch' || c.type === 'push_button') {
      prevSwitchStates[c.id] = Boolean(c.props.closed);
    } else if (c.type === 'function_gen') {
      prevFgSigns[c.id] = evalFunctionGenVoltage(c, 0) >= Number(c.props.offset ?? 2.5);
    } else if (isMcuComponent(c)) {
      mcuStates[c.id] = createMcuRuntime(c);
    }
  }

  return {
    simTimeSec: 0,
    dt: 20e-6,
    capVoltages,
    capCurrents,
    indCurrents,
    indVoltages,
    motorOmega,
    motorCurrent,
    motorVoltage,
    motorAngleDeg,
    motorStalled,
    relayClosed,
    prevSwitchStates,
    prevFgSigns,
    beStepsRemaining: 2,
    thermalStates: {},
    prevNetVoltages: {},
    diodeIntVoltages: {},
    mcuStates,
  };
}

export interface TransientStepResult {
  solverResult: SolverResult;
  newlyFailedIds: string[];
  newEvents: SimEvent[];
  probeSamples: [number, number, number, number]; // NaN if channel unassigned
  dtUsed: number;
}

const DT_MIN = 1e-6;
const DT_MAX = 5e-3;

function isDiodeLike(type: ComponentInstance['type']): boolean {
  return (
    type === 'led' ||
    type === 'signal_diode' ||
    type === 'rectifier_diode' ||
    type === 'zener_diode'
  );
}

function computeMaxDtForSources(
  schematic: CircuitSchematic,
  tSec: number,
  mcuStates: Record<string, McuRuntimeState>
): {
  maxDt: number;
  hitsSquareEdge: boolean;
} {
  let maxDt = DT_MAX;
  let hitsSquareEdge = false;

  for (const c of schematic.components) {
    if (c.type === 'function_gen' && c.props.enabled !== false) {
      const freq = Math.max(0.01, Number(c.props.frequency ?? 1000));
      const period = 1 / freq;
      maxDt = Math.min(maxDt, Math.max(DT_MIN, period / 48));

      if (String(c.props.waveform ?? 'sine') === 'square') {
        const duty = Math.max(0.05, Math.min(0.95, Number(c.props.dutyCycle ?? 50) / 100));
        const phase = ((tSec * freq) % 1 + 1) % 1;
        const distToDuty = phase < duty ? (duty - phase) * period : (1 - phase) * period;
        if (distToDuty > 1e-8 && distToDuty < maxDt) {
          maxDt = Math.max(DT_MIN, distToDuty + 2e-7);
          hitsSquareEdge = true;
        }
      }
    } else if (!c.failed && isMcuComponent(c)) {
      const rt = mcuStates[c.id];
      if (rt && !rt.core.halted && !rt.core.sleeping && !rt.core.brownOut) {
        const clockHz = Math.max(100, Number(c.props.clockHz ?? 10000));
        const awakeCap = Math.max(20e-6, Math.min(2e-3, 4 / clockHz));
        maxDt = Math.min(maxDt, awakeCap);
        const pwmActive =
          (rt.core instanceof Rv32iCore
            ? rt.core.pwmEn
            : rt.core.sfr[0xa1 - 0x80] & 0x03) !== 0;
        if (pwmActive) {
          const pwmCap = Math.max(10e-6, Math.min(2e-3, (256 / clockHz) / 16));
          maxDt = Math.min(maxDt, pwmCap);
        }
      }
      // If MCU is sleeping (WFI / PCON.IDL) or halted/brownOut, do not restrict maxDt:
      // allows DT_MAX (5 ms) fast-forward!
    }
  }

  return { maxDt, hitsSquareEdge };
}

function getProbeVoltage(
  target: ProbeTarget,
  schematic: CircuitSchematic,
  pinVoltages: Record<string, number>,
  nets: SolverResult['nets'],
  pinNetIds: Record<string, number>,
  wireById?: Map<string, WireInstance>
): number {
  if (target.componentId && target.pinId) {
    const v = pinVoltages[`${target.componentId}.${target.pinId}`];
    if (v !== undefined) return v;
  }
  if (target.wireId) {
    const wire = wireById ? wireById.get(target.wireId) : schematic.wires.find((w) => w.id === target.wireId);
    if (wire) {
      if (wire.from) {
        const v = pinVoltages[`${wire.from.componentId}.${wire.from.pinId}`];
        if (v !== undefined) return v;
      }
      if (wire.to) {
        const v = pinVoltages[`${wire.to.componentId}.${wire.to.pinId}`];
        if (v !== undefined) return v;
      }
      for (const c of schematic.components) {
        const def = PARTS_BY_TYPE[c.type];
        if (!def) continue;
        for (const p of def.pins) {
          const k = `${c.id}.${p.id}`;
          const nid = pinNetIds[k];
          if (nid !== undefined) {
            const net = nets.find((n) => n.id === nid);
            if (net) return net.voltage;
          }
        }
      }
    }
  }
  return NaN;
}

function computeSolverTopoKey(s: CircuitSchematic): string {
  let key = `${s.components.length}|${s.wires.length}|`;
  for (let i = 0; i < s.components.length; i++) {
    const c = s.components[i];
    key += `${c.id}:${c.type}:${c.x},${c.y}:${c.rotation}:${c.flipX ? 1 : 0}${c.flipY ? 1 : 0};`;
  }
  key += '|';
  for (let i = 0; i < s.wires.length; i++) {
    const w = s.wires[i];
    key += `${w.id}:${w.from?.componentId ?? ''}.${w.from?.pinId ?? ''}->${w.to?.componentId ?? ''}.${w.to?.pinId ?? ''}:`;
    for (let j = 0; j < w.points.length; j++) {
      key += `${w.points[j].x},${w.points[j].y};`;
    }
  }
  return key;
}

function computeSolverPreKey(topoKey: string, s: CircuitSchematic): string {
  let stateBits = '';
  for (let i = 0; i < s.components.length; i++) {
    const c = s.components[i];
    const closed = c.props.closed === true ? 1 : 0;
    const enabled = c.props.enabled === false ? 0 : 1;
    const failed = c.failed ? 1 : 0;
    const rInt = c.type === 'battery' ? Number(c.props.internalResistance ?? 0.1) <= 1e-9 ? 'I' : 'R' : '';
    const rOut = c.type === 'function_gen' ? Number(c.props.outputImpedance ?? 0.1) <= 1e-9 ? 'I' : 'R' : '';
    const gType = c.type === 'logic_gate' ? String(c.props.gateType ?? 'AND') : '';
    stateBits += `${failed}${closed}${enabled}${rInt}${rOut}${gType},`;
  }
  return `${topoKey}#${stateBits}`;
}

export function stepTransient(
  schematic: CircuitSchematic,
  state: TransientState,
  failureMode: FailureModeSetting,
  probeTargets: ProbeTarget[],
  forcedMaxDt?: number
): TransientStepResult {
  const t0 = performance.now();
  const topoKey = computeSolverTopoKey(schematic);
  let graph: NetGraph;
  if (state.cachedTopoKey === topoKey && state.cachedGraph) {
    graph = state.cachedGraph;
  } else {
    graph = buildNetGraph(schematic);
    state.cachedTopoKey = topoKey;
    state.cachedGraph = graph;
    state.cachedWireById = new Map(schematic.wires.map((w) => [w.id, w]));
  }
  const preKey = computeSolverPreKey(topoKey, schematic);
  let preDiags: DiagnosticMessage[];
  if (state.cachedPreKey === preKey && state.cachedPreDiags) {
    preDiags = state.cachedPreDiags;
  } else {
    preDiags = runPreChecks(schematic, graph, true);
    state.cachedPreKey = preKey;
    state.cachedPreDiags = preDiags;
  }
  const hasFatal = preDiags.some((d) => d.severity === 'error');

  if (schematic.components.length === 0 || hasFatal) {
    return {
      solverResult: {
        ok: !hasFatal,
        diagnostics: preDiags,
        nets: graph.nets,
        pinVoltages: {},
        pinNetIds: graph.pinNetIds,
        pinNetNames: graph.pinNetNames,
        telemetry: {},
        totalSupplyCurrent: 0,
        totalPowerDissipated: 0,
        iterations: 0,
        solveTimeMs: performance.now() - t0,
      },
      newlyFailedIds: [],
      newEvents: [],
      probeSamples: [NaN, NaN, NaN, NaN],
      dtUsed: 0,
    };
  }

  const activeComps = schematic.components.filter((comp) => {
    const def = PARTS_BY_TYPE[comp.type];
    if (!def) return false;
    return def.pins.some((p) => graph.pinByKey.get(`${comp.id}.${p.id}`)?.wired);
  });

  // Lazily initialize new dynamic components & detect switch transitions
  for (const c of activeComps) {
    if (c.type === 'capacitor' && state.capVoltages[c.id] === undefined) {
      state.capVoltages[c.id] = Number(c.props.initialVoltage ?? 0);
      state.capCurrents[c.id] = 0;
    }
    if (c.type === 'inductor' && state.indCurrents[c.id] === undefined) {
      state.indCurrents[c.id] = Number(c.props.initialCurrent ?? 0);
      state.indVoltages[c.id] = 0;
    }
    if (c.type === 'dc_motor' && state.motorOmega[c.id] === undefined) {
      state.motorOmega[c.id] = 0;
      state.motorCurrent[c.id] = 0;
      state.motorVoltage[c.id] = 0;
      state.motorAngleDeg[c.id] = 0;
      state.motorStalled[c.id] = false;
    }
    if (c.type === 'relay' && state.relayClosed[c.id] === undefined) {
      state.relayClosed[c.id] = false;
    }
    if (c.type === 'spst_switch' || c.type === 'push_button') {
      const closed = Boolean(c.props.closed);
      if (state.prevSwitchStates[c.id] !== undefined && state.prevSwitchStates[c.id] !== closed) {
        state.beStepsRemaining = 2;
        state.dt = Math.min(state.dt, 10e-6);
      }
      state.prevSwitchStates[c.id] = closed;
    }
    if (isMcuComponent(c)) {
      syncMcuRuntime(c, state);
    }
  }

  const mcuStepTargets = new Map<string, { targets: McuPinTarget[]; sleeping: boolean; gpioPu: number; failedPins: Set<string> }>();
  for (const c of activeComps) {
    if (isMcuComponent(c)) {
      const rt = syncMcuRuntime(c, state);
      mcuStepTargets.set(c.id, {
        targets: rt.pinTargets,
        sleeping: rt.core.sleeping,
        gpioPu: rt.core instanceof Rv32iCore ? rt.core.gpioPu : 0,
        failedPins: rt.failedPins,
      });
    }
  }

  const sourceLimits = computeMaxDtForSources(schematic, state.simTimeSec, state.mcuStates);
  let dt = Math.min(state.dt, sourceLimits.maxDt);
  if (forcedMaxDt !== undefined && forcedMaxDt > 0) {
    dt = Math.min(dt, forcedMaxDt);
  }
  dt = Math.max(DT_MIN, dt);

  const benchCcMode = new Map<string, boolean>();
  for (const c of activeComps) {
    if (c.type === 'bench_supply') benchCcMode.set(c.id, false);
  }

  const numBaseNets = graph.numNonGroundNets;
  const diodeInternalNode = new Map<string, number>();
  let nextAuxNode = numBaseNets + 1;
  for (const c of activeComps) {
    if (isDiodeLike(c.type) && !c.failed) {
      diodeInternalNode.set(c.id, nextAuxNode++);
    }
  }
  const totalNodeVars = nextAuxNode - 1;

  const solveAtStep = (
    stepDt: number,
    tNext: number,
    useBackwardEuler: boolean,
    gminVal: number,
    warmOverrideX?: Float64Array
  ) => {
    const vSourceBranchIdx = new Map<string, number>();
    let branchCount = 0;
    for (const c of activeComps) {
      if (c.failed) continue;
      if (c.type === 'battery') {
        vSourceBranchIdx.set(c.id, totalNodeVars + branchCount++);
      } else if (c.type === 'function_gen' && c.props.enabled !== false) {
        vSourceBranchIdx.set(c.id, totalNodeVars + branchCount++);
      } else if (c.type === 'bench_supply' && c.props.enabled !== false && !benchCcMode.get(c.id)) {
        vSourceBranchIdx.set(c.id, totalNodeVars + branchCount++);
      }
    }

    const size = totalNodeVars + branchCount;
    if (size === 0) {
      return {
        x: new Float64Array(0),
        vSourceBranchIdx,
        capEqMap: new Map<string, { geq: number; ieq: number; esr: number }>(),
        indEqMap: new Map<string, { geq: number; ieq: number; dcr: number }>(),
        motorEqMap: new Map<string, { geq: number; ieq: number; ra: number; eb: number }>(),
        iterations: 1,
        converged: true,
        singularRow: undefined as number | undefined,
      };
    }

    const A = new Float64Array(size * size);
    const rhs = new Float64Array(size);

    const addA = (rowNode: number, colNode: number, val: number) => {
      if (rowNode > 0 && colNode > 0) {
        A[(rowNode - 1) * size + (colNode - 1)] += val;
      }
    };

    const addRhs = (node: number, val: number) => {
      if (node > 0) rhs[node - 1] += val;
    };

    const stampG = (n1: number, n2: number, g: number) => {
      if (n1 > 0) A[(n1 - 1) * size + (n1 - 1)] += g;
      if (n2 > 0) A[(n2 - 1) * size + (n2 - 1)] += g;
      if (n1 > 0 && n2 > 0) {
        A[(n1 - 1) * size + (n2 - 1)] -= g;
        A[(n2 - 1) * size + (n1 - 1)] -= g;
      }
    };

    const stampI = (nFrom: number, nTo: number, iVal: number) => {
      if (nFrom > 0) rhs[nFrom - 1] -= iVal;
      if (nTo > 0) rhs[nTo - 1] += iVal;
    };

    const stampVSource = (nPos: number, nNeg: number, brIdx: number, vVal: number, rInt: number) => {
      if (nPos > 0) {
        A[(nPos - 1) * size + brIdx] -= 1;
        A[brIdx * size + (nPos - 1)] += 1;
      }
      if (nNeg > 0) {
        A[(nNeg - 1) * size + brIdx] += 1;
        A[brIdx * size + (nNeg - 1)] -= 1;
      }
      A[brIdx * size + brIdx] += rInt;
      rhs[brIdx] += vVal;
    };

    const capEqMap = new Map<string, { geq: number; ieq: number; esr: number }>();
    const indEqMap = new Map<string, { geq: number; ieq: number; dcr: number }>();
    const motorEqMap = new Map<string, { geq: number; ieq: number; ra: number; eb: number }>();

    const xPrev = new Float64Array(size);
    if (warmOverrideX && warmOverrideX.length === size) {
      xPrev.set(warmOverrideX);
    } else {
      for (let n = 1; n <= numBaseNets; n++) {
        xPrev[n - 1] = state.prevNetVoltages[n] ?? 0;
      }
      // Initialize internal diode nodes smoothly from previous converged internal voltage
      for (const c of activeComps) {
        if (!c.failed && isDiodeLike(c.type)) {
          const nInt = diodeInternalNode.get(c.id)!;
          const savedInt = state.diodeIntVoltages[c.id];
          if (savedInt !== undefined) {
            xPrev[nInt - 1] = savedInt;
          } else {
            const nK = getCompNet(graph, c.id, 'cathode');
            xPrev[nInt - 1] = nK > 0 ? xPrev[nK - 1] : 0;
          }
        }
      }
    }

    const hasPrevTime = Object.keys(state.prevNetVoltages).length > 0 || Boolean(warmOverrideX);
    const diodeOldVd = new Map<string, number>();
    const diodeHasPrev = new Map<string, boolean>();
    const bjtOldV = new Map<string, { vbe: number; vbc: number }>();
    const mosOldV = new Map<string, { vgs: number; vds: number }>();
    const opampOldDiff = new Map<string, number>();

    for (const c of activeComps) {
      if (c.failed) continue;
      if (isDiodeLike(c.type)) {
        const nA = getCompNet(graph, c.id, 'anode');
        const nInt = diodeInternalNode.get(c.id)!;
        const hasDPrev = state.diodeIntVoltages[c.id] !== undefined || Boolean(warmOverrideX);
        diodeHasPrev.set(c.id, hasDPrev);
        diodeOldVd.set(c.id, hasDPrev ? (nA > 0 ? xPrev[nA - 1] : 0) - xPrev[nInt - 1] : 0);
      } else if (c.type === 'npn_bjt' || c.type === 'pnp_bjt') {
        const pol = c.type === 'npn_bjt' ? 1 : -1;
        const nB = getCompNet(graph, c.id, 'base');
        const nC = getCompNet(graph, c.id, 'collector');
        const nE = getCompNet(graph, c.id, 'emitter');
        const vB = nB > 0 ? xPrev[nB - 1] : 0;
        const vC = nC > 0 ? xPrev[nC - 1] : 0;
        const vE = nE > 0 ? xPrev[nE - 1] : 0;
        bjtOldV.set(c.id, { vbe: pol * (vB - vE), vbc: pol * (vB - vC) });
      } else if (c.type === 'n_mosfet' || c.type === 'p_mosfet') {
        const pol = c.type === 'n_mosfet' ? 1 : -1;
        const nG = getCompNet(graph, c.id, 'gate');
        const nD = getCompNet(graph, c.id, 'drain');
        const nS = getCompNet(graph, c.id, 'source');
        const vG = nG > 0 ? xPrev[nG - 1] : 0;
        const vD = nD > 0 ? xPrev[nD - 1] : 0;
        const vS = nS > 0 ? xPrev[nS - 1] : 0;
        mosOldV.set(c.id, { vgs: pol * (vG - vS), vds: pol * (vD - vS) });
      } else if (c.type === 'op_amp') {
        const nP = getCompNet(graph, c.id, 'in_pos');
        const nN = getCompNet(graph, c.id, 'in_neg');
        opampOldDiff.set(c.id, (nP > 0 ? xPrev[nP - 1] : 0) - (nN > 0 ? xPrev[nN - 1] : 0));
      }
    }

    const xSol = new Float64Array(size);
    const MAX_ITERS = 110;
    let iter = 0;
    let converged = false;

    for (iter = 1; iter <= MAX_ITERS; iter++) {
      A.fill(0);
      rhs.fill(0);
      capEqMap.clear();
      indEqMap.clear();
      motorEqMap.clear();

      for (let n = 1; n <= totalNodeVars; n++) {
        A[(n - 1) * size + (n - 1)] += gminVal;
      }

      let hadPnjLim = false;

      for (const comp of activeComps) {
        if (comp.type === 'ground' || comp.type === 'scope_probe') continue;

        if (comp.type === 'resistor') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nB = getCompNet(graph, comp.id, 'b');
          const r = comp.failed ? R_OPEN : Math.max(1e-4, Number(comp.props.resistance ?? 1000));
          stampG(nA, nB, 1 / r);
        } else if (comp.type === 'potentiometer') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nW = getCompNet(graph, comp.id, 'wiper');
          const nB = getCompNet(graph, comp.id, 'b');
          if (comp.failed) {
            stampG(nA, nW, 1 / R_OPEN);
            stampG(nW, nB, 1 / R_OPEN);
          } else {
            const rTot = Math.max(1e-2, Number(comp.props.resistance ?? 10000));
            const alpha = Math.max(0, Math.min(100, Number(comp.props.wiper ?? 50))) / 100;
            stampG(nA, nW, 1 / Math.max(0.01, rTot * alpha));
            stampG(nW, nB, 1 / Math.max(0.01, rTot * (1 - alpha)));
          }
        } else if (comp.type === 'capacitor') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nB = getCompNet(graph, comp.id, 'b');
          if (comp.failed) {
            stampG(nA, nB, 1 / R_SHORT_FAIL);
          } else {
            const cap = Math.max(1e-12, Number(comp.props.capacitance ?? 1e-6));
            const esr = Math.max(0, Number(comp.props.esr ?? 0.05));
            const vPrev = state.capVoltages[comp.id] ?? 0;
            const iPrev = state.capCurrents[comp.id] ?? 0;

            const gc = useBackwardEuler ? cap / stepDt : (2 * cap) / stepDt;
            const iHist = useBackwardEuler ? gc * vPrev : gc * vPrev + iPrev;
            const denom = 1 + gc * esr;
            const geq = gc / denom;
            const ieq = iHist / denom;

            capEqMap.set(comp.id, { geq, ieq, esr });
            stampG(nA, nB, geq);
            stampI(nB, nA, ieq);
          }
        } else if (comp.type === 'inductor') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nB = getCompNet(graph, comp.id, 'b');
          if (comp.failed) {
            stampG(nA, nB, 1 / R_OPEN);
          } else {
            const ind = Math.max(1e-9, Number(comp.props.inductance ?? 10e-3));
            const dcr = Math.max(0, Number(comp.props.dcr ?? 0.1));
            const iPrev = state.indCurrents[comp.id] ?? 0;
            const vPrev = state.indVoltages[comp.id] ?? 0;

            const gl = useBackwardEuler ? stepDt / ind : stepDt / (2 * ind);
            const iHist = useBackwardEuler ? iPrev : iPrev + gl * vPrev;
            const denom = 1 + gl * dcr;
            const geq = gl / denom;
            const ieq = iHist / denom;

            indEqMap.set(comp.id, { geq, ieq, dcr });
            stampG(nA, nB, geq);
            stampI(nA, nB, ieq);
          }
        } else if (comp.type === 'spst_switch' || comp.type === 'push_button') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nB = getCompNet(graph, comp.id, 'b');
          const r = !comp.failed && comp.props.closed === true ? R_SWITCH_CLOSED : R_OPEN;
          stampG(nA, nB, 1 / r);
        } else if (comp.type === 'fuse') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nB = getCompNet(graph, comp.id, 'b');
          const r = comp.failed ? R_OPEN : R_FUSE_INTACT;
          stampG(nA, nB, 1 / r);
        } else if (comp.type === 'voltmeter') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          stampG(nP, nN, 1 / R_VOLTMETER);
        } else if (comp.type === 'ammeter') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          const r = comp.failed ? R_OPEN : R_AMMETER;
          stampG(nP, nN, 1 / r);
        } else if (comp.type === 'battery') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          if (comp.failed) {
            stampG(nP, nN, 1 / R_OPEN);
          } else {
            const v = Number(comp.props.voltage ?? 5);
            const rInt = Math.max(0, Number(comp.props.internalResistance ?? 0.1));
            stampVSource(nP, nN, vSourceBranchIdx.get(comp.id)!, v, rInt);
          }
        } else if (comp.type === 'function_gen') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          if (comp.props.enabled === false) {
            stampG(nP, nN, 1 / R_OPEN);
          } else {
            const v = evalFunctionGenVoltage(comp, tNext);
            const rOut = Math.max(0, Number(comp.props.outputImpedance ?? 0.1));
            stampVSource(nP, nN, vSourceBranchIdx.get(comp.id)!, v, rOut);
          }
        } else if (comp.type === 'bench_supply') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          if (comp.props.enabled === false) {
            stampG(nP, nN, 1 / R_OPEN);
          } else if (benchCcMode.get(comp.id)) {
            const iLim = Math.max(0.001, Number(comp.props.currentLimit ?? 0.5));
            stampI(nN, nP, iLim);
            stampG(nP, nN, gminVal);
          } else {
            const v = Number(comp.props.voltage ?? 5);
            stampVSource(nP, nN, vSourceBranchIdx.get(comp.id)!, v, R_BENCH_SENSE);
          }
        } else if (comp.type === 'led') {
          const nA = getCompNet(graph, comp.id, 'anode');
          const nK = getCompNet(graph, comp.id, 'cathode');
          if (comp.failed) {
            stampG(nA, nK, 1 / R_OPEN);
          } else {
            const nInt = diodeInternalNode.get(comp.id)!;
            const color = ((comp.props.color as LedColor) || 'red') in LED_MODELS
              ? (comp.props.color as LedColor)
              : 'red';
            const model = LED_MODELS[color];
            const nVt = model.n * VT;
            const vcrit = nVt * Math.log(nVt / (Math.SQRT2 * model.is));

            const vA = nA > 0 ? xPrev[nA - 1] : 0;
            const vInt = xPrev[nInt - 1];
            const rawVd = vA - vInt;
            const oldVd = diodeOldVd.get(comp.id) ?? 0;
            const vd =
              iter === 1 && !diodeHasPrev.get(comp.id)
                ? model.vfNominal * 0.7
                : pnjlim(rawVd, oldVd, nVt, vcrit);
            if ((iter === 1 && !diodeHasPrev.get(comp.id)) || Math.abs(vd - rawVd) > 1e-6) {
              hadPnjLim = true;
            }
            diodeOldVd.set(comp.id, vd);

            const expArg = Math.min(60, Math.max(-40, vd / nVt));
            const expVal = Math.exp(expArg);
            const id = model.is * (expVal - 1);
            const gd = (model.is / nVt) * expVal + gminVal;
            const ieq = id - gd * vd;

            stampG(nA, nInt, gd);
            stampI(nA, nInt, ieq);
            stampG(nInt, nK, 1 / model.rs);
          }
        } else if (
          comp.type === 'signal_diode' ||
          comp.type === 'rectifier_diode' ||
          comp.type === 'zener_diode'
        ) {
          const nA = getCompNet(graph, comp.id, 'anode');
          const nK = getCompNet(graph, comp.id, 'cathode');
          if (comp.failed) {
            stampG(nA, nK, 1 / R_SHORT_FAIL);
          } else {
            const nInt = diodeInternalNode.get(comp.id)!;
            const params = getDiodeModelParams(comp);
            const nVt = params.n * VT;
            const vcrit = nVt * Math.log(nVt / (Math.SQRT2 * params.is));

            const vA = nA > 0 ? xPrev[nA - 1] : 0;
            const vInt = xPrev[nInt - 1];
            const rawVd = vA - vInt;
            const oldVd = diodeOldVd.get(comp.id) ?? 0;

            let vd =
              iter === 1 && !diodeHasPrev.get(comp.id)
                ? params.vfInit * 0.5
                : pnjlim(rawVd, oldVd, nVt, vcrit);
            if (params.zenerVoltage !== undefined) {
              const nRevVt = 1.15 * VT;
              const vShift = params.zenerVoltage - nRevVt * Math.log(0.005 / 1e-8 + 1);
              const vcritRev = nRevVt * Math.log(nRevVt / (Math.SQRT2 * 1e-8));
              const rawRev = -rawVd - vShift;
              const oldRev = -oldVd - vShift;
              const limRev = pnjlim(rawRev, oldRev, nRevVt, vcritRev);
              if (Math.abs(limRev - rawRev) > 1e-6) {
                vd = -(limRev + vShift);
                hadPnjLim = true;
              }
            }
            if ((iter === 1 && !diodeHasPrev.get(comp.id)) || Math.abs(vd - rawVd) > 1e-6) {
              hadPnjLim = true;
            }
            diodeOldVd.set(comp.id, vd);

            const ev = evalDiodeCurrent(vd, params);
            const iNet = ev.id - ev.idRev;
            const gNet = ev.gd + ev.gdRev + gminVal;
            const ieq = iNet - gNet * vd;

            stampG(nA, nInt, gNet);
            stampI(nA, nInt, ieq);
            stampG(nInt, nK, 1 / params.rs);
          }
        } else if (comp.type === 'npn_bjt' || comp.type === 'pnp_bjt') {
          const nB = getCompNet(graph, comp.id, 'base');
          const nC = getCompNet(graph, comp.id, 'collector');
          const nE = getCompNet(graph, comp.id, 'emitter');
          if (comp.failed) {
            stampG(nC, nE, 1 / R_SHORT_FAIL);
          } else {
            const pol = comp.type === 'npn_bjt' ? 1 : -1;
            const beta = Math.max(5, Number(comp.props.beta ?? 100));
            const vB = nB > 0 ? xPrev[nB - 1] : 0;
            const vC = nC > 0 ? xPrev[nC - 1] : 0;
            const vE = nE > 0 ? xPrev[nE - 1] : 0;

            const rawVbe = pol * (vB - vE);
            const rawVbc = pol * (vB - vC);
            const prev = bjtOldV.get(comp.id) ?? { vbe: 0, vbc: 0 };
            const nVtF = 1.04 * VT;
            const nVtR = 1.0 * VT;
            const vcritF = nVtF * Math.log(nVtF / (Math.SQRT2 * 1e-13));
            const vcritR = nVtR * Math.log(nVtR / (Math.SQRT2 * 1e-13));

            const vbe =
              iter === 1 && !hasPrevTime ? 0.55 : pnjlim(rawVbe, prev.vbe, nVtF, vcritF);
            const vbc =
              iter === 1 && !hasPrevTime ? -0.5 : pnjlim(rawVbc, prev.vbc, nVtR, vcritR);

            if (
              (iter === 1 && !hasPrevTime) ||
              Math.abs(vbe - rawVbe) > 1e-6 ||
              Math.abs(vbc - rawVbc) > 1e-6
            ) {
              hadPnjLim = true;
            }
            bjtOldV.set(comp.id, { vbe, vbc });

            const ev = evalBjt(vbe, vbc, beta, gminVal);
            const jBB = ev.dib_dvbe + ev.dib_dvbc;
            const jBC = -ev.dib_dvbc;
            const jBE = -ev.dib_dvbe;
            const jCB = ev.dic_dvbe + ev.dic_dvbc;
            const jCC = -ev.dic_dvbc;
            const jCE = -ev.dic_dvbe;

            addA(nB, nB, jBB);
            addA(nB, nC, jBC);
            addA(nB, nE, jBE);
            addA(nC, nB, jCB);
            addA(nC, nC, jCC);
            addA(nC, nE, jCE);
            addA(nE, nB, -(jBB + jCB));
            addA(nE, nC, -(jBC + jCC));
            addA(nE, nE, -(jBE + jCE));

            const rhsB = pol * (ev.dib_dvbe * vbe + ev.dib_dvbc * vbc - ev.ib);
            const rhsC = pol * (ev.dic_dvbe * vbe + ev.dic_dvbc * vbc - ev.ic);
            addRhs(nB, rhsB);
            addRhs(nC, rhsC);
            addRhs(nE, -(rhsB + rhsC));
          }
        } else if (comp.type === 'n_mosfet' || comp.type === 'p_mosfet') {
          const nG = getCompNet(graph, comp.id, 'gate');
          const nD = getCompNet(graph, comp.id, 'drain');
          const nS = getCompNet(graph, comp.id, 'source');
          if (comp.failed) {
            stampG(nD, nS, 1 / R_SHORT_FAIL);
          } else {
            const pol = comp.type === 'n_mosfet' ? 1 : -1;
            const vth = Math.max(0.2, Number(comp.props.vth ?? 2.0));
            const kp = Math.max(0.005, Number(comp.props.kp ?? 1.2));
            const vG = nG > 0 ? xPrev[nG - 1] : 0;
            const vD = nD > 0 ? xPrev[nD - 1] : 0;
            const vS = nS > 0 ? xPrev[nS - 1] : 0;

            const rawVgs = pol * (vG - vS);
            const rawVds = pol * (vD - vS);
            const prev = mosOldV.get(comp.id) ?? { vgs: 0, vds: 0 };

            const vgs = iter === 1 && !hasPrevTime ? rawVgs : fetlim(rawVgs, prev.vgs, vth);
            const vdsStep = rawVds - prev.vds;
            const vds =
              iter === 1 && !hasPrevTime
                ? rawVds
                : Math.abs(vdsStep) > 3.0
                ? prev.vds + Math.sign(vdsStep) * 3.0
                : rawVds;

            if (Math.abs(vgs - rawVgs) > 1e-6 || Math.abs(vds - rawVds) > 1e-6) {
              hadPnjLim = true;
            }
            mosOldV.set(comp.id, { vgs, vds });

            const ev = evalMosfet(vgs, vds, vth, kp, gminVal);
            stampG(nG, nS, 1e-11);

            addA(nD, nG, ev.gm);
            addA(nD, nD, ev.gds);
            addA(nD, nS, -(ev.gm + ev.gds));
            addA(nS, nG, -ev.gm);
            addA(nS, nD, -ev.gds);
            addA(nS, nS, ev.gm + ev.gds);

            const rhsD = pol * (ev.gm * vgs + ev.gds * vds - ev.idTotal);
            addRhs(nD, rhsD);
            addRhs(nS, -rhsD);
          }
        } else if (comp.type === 'op_amp') {
          const nInP = getCompNet(graph, comp.id, 'in_pos');
          const nInN = getCompNet(graph, comp.id, 'in_neg');
          const nVcc = getCompNet(graph, comp.id, 'vcc');
          const nVee = getCompNet(graph, comp.id, 'vee');
          const nOut = getCompNet(graph, comp.id, 'out');
          if (comp.failed) {
            stampG(nOut, nVee, 1 / R_OPEN);
          } else {
            stampG(nInP, nInN, 1 / 1e7);
            stampG(nInP, nVee, 1e-9);
            stampG(nInN, nVee, 1e-9);
            stampG(nVcc, nVee, 1 / 20000);

            const vP = nInP > 0 ? xPrev[nInP - 1] : 0;
            const vN = nInN > 0 ? xPrev[nInN - 1] : 0;
            const vVcc = nVcc > 0 ? xPrev[nVcc - 1] : 0;
            const vVee = nVee > 0 ? xPrev[nVee - 1] : 0;
            const vOut = nOut > 0 ? xPrev[nOut - 1] : 0;

            const vSpan = Math.max(0, vVcc - vVee);
            if (vSpan < 0.5) {
              stampG(nOut, nVee, 1 / 1000);
            } else {
              stampI(nVcc, nVee, 1e-3);
              const rawDiff = vP - vN;
              const oldDiff = opampOldDiff.get(comp.id) ?? 0;
              let vDiff = rawDiff;
              if (iter > 1 && Math.abs(rawDiff - oldDiff) > 0.35) {
                vDiff = oldDiff + Math.sign(rawDiff - oldDiff) * 0.35;
                hadPnjLim = true;
              }
              opampOldDiff.set(comp.id, vDiff);

              const aol = Math.max(100, Number(comp.props.gain ?? 100000));
              const vMid = 0.5 * (vVcc + vVee);
              const vSwing = Math.max(0.05, 0.5 * vSpan - 0.1);
              const u = Math.max(-25, Math.min(25, (aol * vDiff) / vSwing));
              const th = Math.tanh(u);
              const sech2 = Math.max(1e-12, 1 - th * th);
              const vTarget = vMid + vSwing * th;
              const dvTarget_dDiff = aol * sech2;
              const gOut = 1 / 50;

              addA(nOut, nOut, gOut);
              addA(nOut, nInP, -dvTarget_dDiff * gOut);
              addA(nOut, nInN, dvTarget_dDiff * gOut);
              addA(nOut, nVcc, -0.5 * (1 + th) * gOut);
              addA(nOut, nVee, -0.5 * (1 - th) * gOut);

              const rhsOut =
                gOut *
                (vTarget -
                  dvTarget_dDiff * vDiff -
                  0.5 * (1 + th) * vVcc -
                  0.5 * (1 - th) * vVee);
              addRhs(nOut, rhsOut);

              const iOutIntoOpamp = (vOut - vTarget) * gOut;
              if (iOutIntoOpamp < 0) addRhs(nVcc, iOutIntoOpamp);
              else addRhs(nVee, iOutIntoOpamp);
            }
          }
        } else if (comp.type === 'logic_gate') {
          const nA = getCompNet(graph, comp.id, 'in_a');
          const nB = getCompNet(graph, comp.id, 'in_b');
          const nOut = getCompNet(graph, comp.id, 'out');
          const gateType = (comp.props.gateType as LogicGateKind) || 'AND';
          const family = (comp.props.logicFamily as LogicFamily) || 'cmos_5v';
          if (comp.failed) {
            stampG(nOut, 0, 1 / R_OPEN);
          } else {
            stampG(nA, 0, 1 / 1e6);
            if (gateType !== 'NOT') stampG(nB, 0, 1 / 1e6);

            const vA = nA > 0 ? xPrev[nA - 1] : 0;
            const vB = nB > 0 ? xPrev[nB - 1] : 0;
            const ev = evalLogicGate(gateType, family, vA, vB);
            const gOut = 1 / 50;

            addA(nOut, nOut, gOut);
            addA(nOut, nA, -ev.dvTarget_dVa * gOut);
            if (gateType !== 'NOT' && nB > 0) addA(nOut, nB, -ev.dvTarget_dVb * gOut);
            addRhs(nOut, gOut * (ev.vTarget - ev.dvTarget_dVa * vA - ev.dvTarget_dVb * vB));
          }
        } else if (comp.type === 'dc_motor') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          if (comp.failed) {
            stampG(nP, nN, 1 / R_OPEN);
          } else {
            const params = getMotorParams(comp);
            const omegaPrev = state.motorOmega[comp.id] ?? 0;
            const eb = params.ke * omegaPrev;
            const iPrev = state.motorCurrent[comp.id] ?? 0;
            const vLPrev = state.motorVoltage[comp.id] ?? 0;

            const gl = useBackwardEuler ? stepDt / params.la : stepDt / (2 * params.la);
            const iHist = useBackwardEuler ? iPrev : iPrev + gl * vLPrev;
            const denom = 1 + gl * params.ra;
            const geq = gl / denom;
            const ieq = (iHist - gl * eb) / denom;

            motorEqMap.set(comp.id, { geq, ieq, ra: params.ra, eb });
            stampG(nP, nN, geq);
            stampI(nP, nN, ieq);
          }
        } else if (comp.type === 'relay') {
          const nCA = getCompNet(graph, comp.id, 'coil_a');
          const nCB = getCompNet(graph, comp.id, 'coil_b');
          const nCom = getCompNet(graph, comp.id, 'com');
          const nNo = getCompNet(graph, comp.id, 'no');
          const nNc = getCompNet(graph, comp.id, 'nc');
          const rCoil = comp.failed ? R_OPEN : Math.max(10, Number(comp.props.coilResistance ?? 120));
          stampG(nCA, nCB, 1 / rCoil);
          const isClosed = !comp.failed && (state.relayClosed[comp.id] ?? false);
          stampG(nCom, nNo, 1 / (isClosed ? R_SWITCH_CLOSED : R_OPEN));
          stampG(nCom, nNc, 1 / (isClosed ? R_OPEN : R_SWITCH_CLOSED));
        } else if (comp.type === 'buzzer') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          const r = comp.failed ? R_OPEN : Math.max(10, Number(comp.props.resistance ?? 120));
          stampG(nP, nN, 1 / r);
        } else if (comp.type === 'rv32i_mcu' || comp.type === 'mcs51_mcu') {
          const nVcc = getCompNet(graph, comp.id, 'vcc');
          const nGnd = getCompNet(graph, comp.id, 'gnd');
          const pinIds = ['a0', 'a1', 'rx', 'tx', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
          if (comp.failed) {
            stampG(nVcc, nGnd, 1 / R_OPEN);
            for (const pid of pinIds) {
              stampG(getCompNet(graph, comp.id, pid), nGnd, 1 / R_OPEN);
            }
          } else {
            const st = mcuStepTargets.get(comp.id);
            const rQuiescent = st?.sleeping ? 50000 : 2000;
            stampG(nVcc, nGnd, 1 / rQuiescent);
            stampG(getCompNet(graph, comp.id, 'a0'), nGnd, 1 / 1e7);
            stampG(getCompNet(graph, comp.id, 'a1'), nGnd, 1 / 1e7);
            stampG(getCompNet(graph, comp.id, 'rx'), nGnd, 1 / 1e7);

            const rPin = Math.max(5, Number(comp.props.pinResistance ?? 100));
            const ioPinIds = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'tx'];
            for (let idx = 0; idx < ioPinIds.length; idx++) {
              const pid = ioPinIds[idx];
              const nPin = getCompNet(graph, comp.id, pid);
              if (nPin < 0) continue;
              const target = st?.targets.find((t) => t.pinId === pid);
              const pinBurnt = st?.failedPins.has(pid) ?? false;
              if (pinBurnt || !target || target.mode === 'hiz') {
                if (!pinBurnt && idx < 8 && st?.gpioPu && ((st.gpioPu >>> idx) & 1)) {
                  stampG(nPin, nVcc, 1 / 10000);
                } else {
                  stampG(nPin, nGnd, 1 / 1e7);
                }
              } else if (target.mode === 'high' || (target.mode === 'pwm' && target.instantHigh)) {
                stampG(nPin, nVcc, 1 / rPin);
              } else {
                stampG(nPin, nGnd, 1 / rPin);
              }
            }
          }
        }
      }

      const sol = solveLinearSystemInPlace(A, rhs, size, xSol);
      if (sol.singularRow !== undefined) {
        return {
          x: sol.x,
          vSourceBranchIdx,
          capEqMap,
          indEqMap,
          motorEqMap,
          iterations: iter,
          converged: false,
          singularRow: sol.singularRow,
        };
      }

      let maxDiff = 0;
      for (let i = 0; i < size; i++) {
        if (!Number.isFinite(xSol[i])) {
          return {
            x: xPrev,
            vSourceBranchIdx,
            capEqMap,
            indEqMap,
            motorEqMap,
            iterations: iter,
            converged: false,
            singularRow: undefined as number | undefined,
          };
        }
        const diff = Math.abs(xSol[i] - xPrev[i]);
        if (diff > maxDiff) maxDiff = diff;
      }
      xPrev.set(xSol);

      if (iter > 1 && !hadPnjLim && maxDiff < 1e-7) {
        converged = true;
        break;
      }
    }

    return {
      x: xPrev,
      vSourceBranchIdx,
      capEqMap,
      indEqMap,
      motorEqMap,
      iterations: iter,
      converged,
      singularRow: undefined as number | undefined,
    };
  };

  // Adaptive step retry loop + gmin stepping fallback
  let acceptedDt = dt;
  const useBE = state.beStepsRemaining > 0;
  let tNext = state.simTimeSec + acceptedDt;
  let sol = solveAtStep(acceptedDt, tNext, useBE, GMIN_DEFAULT);
  let totalIters = sol.iterations;

  for (let retry = 0; retry < 4; retry++) {
    if (!sol.converged && acceptedDt > DT_MIN) {
      acceptedDt = Math.max(DT_MIN, acceptedDt * 0.5);
      tNext = state.simTimeSec + acceptedDt;
      sol = solveAtStep(acceptedDt, tNext, true, GMIN_DEFAULT);
      totalIters += sol.iterations;
      continue;
    }
    if (sol.converged && state.simTimeSec > 0 && acceptedDt > DT_MIN * 2) {
      let maxJump = 0;
      for (let n = 1; n <= numBaseNets; n++) {
        const prevV = state.prevNetVoltages[n] ?? 0;
        const nextV = sol.x[n - 1];
        maxJump = Math.max(maxJump, Math.abs(nextV - prevV));
      }
      if (!useBE && maxJump > 0.75) {
        acceptedDt = Math.max(DT_MIN, acceptedDt * 0.5);
        tNext = state.simTimeSec + acceptedDt;
        sol = solveAtStep(acceptedDt, tNext, useBE, GMIN_DEFAULT);
        totalIters += sol.iterations;
        continue;
      }
    }
    break;
  }

  // Fallback: warm-started gmin stepping at smallest time step if still unconverged
  if (!sol.converged && sol.singularRow === undefined) {
    let warmX: Float64Array | undefined;
    let g = 1e-2;
    while (g >= GMIN_DEFAULT) {
      const trySol = solveAtStep(acceptedDt, tNext, true, g, warmX);
      totalIters += trySol.iterations;
      if (trySol.converged) {
        warmX = trySol.x;
        if (g <= GMIN_DEFAULT * 1.1) {
          sol = trySol;
          break;
        }
      }
      g *= 0.1;
    }
  }

  // Bench supply CV/CC check
  for (let modePass = 0; modePass < 6 && sol.converged; modePass++) {
    let switched = false;
    for (const c of activeComps) {
      if (c.type !== 'bench_supply' || c.props.enabled === false) continue;
      const nP = getCompNet(graph, c.id, 'pos');
      const nN = getCompNet(graph, c.id, 'neg');
      const vP = nP > 0 ? sol.x[nP - 1] : 0;
      const vN = nN > 0 ? sol.x[nN - 1] : 0;
      const vSet = Number(c.props.voltage ?? 5);
      const iLim = Math.max(0.001, Number(c.props.currentLimit ?? 0.5));
      const isCc = benchCcMode.get(c.id) ?? false;

      if (!isCc) {
        const br = sol.vSourceBranchIdx.get(c.id);
        const iOut = br !== undefined ? sol.x[br] : 0;
        if (iOut > iLim + 1e-6) {
          benchCcMode.set(c.id, true);
          switched = true;
        }
      } else if (vP - vN > vSet + 1e-4) {
        benchCcMode.set(c.id, false);
        switched = true;
      }
    }
    if (!switched) break;
    sol = solveAtStep(acceptedDt, tNext, useBE, GMIN_DEFAULT);
    totalIters += sol.iterations;
  }

  if (!sol.converged) {
    const nlRefs = activeComps
      .filter((c) => !c.failed && (isDiodeLike(c.type) || c.type.includes('bjt') || c.type.includes('mosfet') || c.type === 'op_amp' || c.type === 'logic_gate'))
      .map((c) => c.ref);
    return {
      solverResult: {
        ok: false,
        diagnostics: [
          ...preDiags,
          {
            severity: 'error',
            code: sol.singularRow !== undefined ? 'SINGULAR_MATRIX' : 'CONVERGENCE',
            message:
              nlRefs.length > 0
                ? `Transient solver failed to converge near t=${(state.simTimeSec * 1000).toFixed(3)} ms (nonlinear parts: ${nlRefs.join(', ')}).`
                : 'Transient solver failed to converge at step.',
          },
        ],
        nets: graph.nets,
        pinVoltages: {},
        pinNetIds: graph.pinNetIds,
        pinNetNames: graph.pinNetNames,
        telemetry: {},
        totalSupplyCurrent: 0,
        totalPowerDissipated: 0,
        iterations: totalIters,
        solveTimeMs: performance.now() - t0,
      },
      newlyFailedIds: [],
      newEvents: [],
      probeSamples: [NaN, NaN, NaN, NaN],
      dtUsed: acceptedDt,
    };
  }

  // Advance transient time & update adaptive dt
  state.simTimeSec = tNext;
  let relayToggled = false;
  let mcuEdgeToggled = false;
  const mcuEvents: SimEvent[] = [];

  // Check relay hysteresis against solved coil voltage for next step
  for (const c of activeComps) {
    if (c.type !== 'relay' || c.failed) continue;
    const nCA = getCompNet(graph, c.id, 'coil_a');
    const nCB = getCompNet(graph, c.id, 'coil_b');
    const vCoil = Math.abs(
      (nCA > 0 ? sol.x[nCA - 1] : 0) - (nCB > 0 ? sol.x[nCB - 1] : 0)
    );
    const pullIn = Math.max(0.2, Number(c.props.pullInVoltage ?? 3.5));
    const dropOut = Math.max(0.05, Number(c.props.dropOutVoltage ?? 1.2));
    const wasClosed = state.relayClosed[c.id] ?? false;
    const nextClosed = wasClosed ? vCoil > dropOut : vCoil >= pullIn;
    if (nextClosed !== wasClosed) {
      state.relayClosed[c.id] = nextClosed;
      relayToggled = true;
    }
  }

  // Step MCUs (clock cycles, GPIO sampling, ADC sampling, brown-out detection)
  for (const c of activeComps) {
    if (!isMcuComponent(c) || c.failed) continue;
    const rt = syncMcuRuntime(c, state);
    const nVcc = getCompNet(graph, c.id, 'vcc');
    const nGnd = getCompNet(graph, c.id, 'gnd');
    const vGnd = nGnd > 0 ? sol.x[nGnd - 1] : 0;
    const vVcc = (nVcc > 0 ? sol.x[nVcc - 1] : 0) - vGnd;
    const vBor = Math.max(0.5, Number(c.props.vBrownOut ?? 2.7));
    const vTh = Math.max(0.8, vVcc * 0.5);

    const pinInputs = Array.from({ length: 8 }, (_, idx) => {
      const nP = getCompNet(graph, c.id, `p${idx}`);
      const vP = (nP > 0 ? sol.x[nP - 1] : 0) - vGnd;
      return vP >= vTh;
    });
    const nA0 = getCompNet(graph, c.id, 'a0');
    const nA1 = getCompNet(graph, c.id, 'a1');
    const adcVolts: [number, number] = [
      (nA0 > 0 ? sol.x[nA0 - 1] : 0) - vGnd,
      (nA1 > 0 ? sol.x[nA1 - 1] : 0) - vGnd,
    ];

    const borChanged = rt.core.setPowerAndInputs(vVcc, vBor, pinInputs, adcVolts);
    if (borChanged) {
      mcuEdgeToggled = true;
      mcuEvents.push({
        id: nextMcuEventId(),
        simTimeMs: state.simTimeSec * 1000,
        severity: rt.core.brownOut ? 'warning' : 'info',
        componentId: c.id,
        componentRef: c.ref,
        message: rt.core.brownOut
          ? `${c.ref} BROWN-OUT RESET: Vcc ${vVcc.toFixed(2)} V < ${vBor.toFixed(2)} V`
          : `${c.ref} Brown-out recovered (Vcc ${vVcc.toFixed(2)} V)`,
      });
    }

    const clockHz = Math.max(100, Number(c.props.clockHz ?? 10000));
    const exactCycles = clockHz * acceptedDt + rt.subCycleRemainder;
    const cyclesToRun = Math.floor(exactCycles);
    rt.subCycleRemainder = exactCycles - cyclesToRun;
    if (cyclesToRun > 0) {
      const outcome = rt.core.stepCycles(cyclesToRun);
      if (outcome.gpioChanged || outcome.wokeFromSleep) {
        mcuEdgeToggled = true;
      }
    }
    rt.pinTargets = rt.core.getPinTargets(rt.failedPins);
  }

  if (sourceLimits.hitsSquareEdge || relayToggled || mcuEdgeToggled) {
    state.beStepsRemaining = 2;
    state.dt = Math.min(acceptedDt, mcuEdgeToggled ? 20e-6 : 10e-6);
  } else {
    state.beStepsRemaining = Math.max(0, state.beStepsRemaining - 1);
    let anySleeping = false;
    for (const c of activeComps) {
      if (isMcuComponent(c) && state.mcuStates[c.id]?.core.sleeping) {
        anySleeping = true;
        break;
      }
    }
    let maxJump = 0;
    for (let n = 1; n <= numBaseNets; n++) {
      maxJump = Math.max(maxJump, Math.abs(sol.x[n - 1] - (state.prevNetVoltages[n] ?? 0)));
    }
    if (anySleeping) {
      state.dt = DT_MAX;
    } else if (maxJump < 0.02 && totalIters <= 20) {
      state.dt = Math.min(DT_MAX, acceptedDt * 1.25);
    } else {
      state.dt = acceptedDt;
    }
  }

  const netVoltages = new Map<number, number>();
  netVoltages.set(0, 0);
  state.prevNetVoltages[0] = 0;
  for (let n = 1; n <= numBaseNets; n++) {
    const v = sol.x[n - 1];
    netVoltages.set(n, v);
    state.prevNetVoltages[n] = v;
  }
  for (const [compId, nInt] of diodeInternalNode.entries()) {
    state.diodeIntVoltages[compId] = sol.x[nInt - 1];
  }
  for (const net of graph.nets) {
    net.voltage = netVoltages.get(net.id) ?? 0;
  }

  const pinVoltages: Record<string, number> = {};
  for (const pe of graph.pinEntries) {
    pinVoltages[pe.key] = netVoltages.get(graph.pinNetIds[pe.key]) ?? 0;
  }

  // Update dynamic states + compute telemetry
  const telemetry: Record<string, PartTelemetry> = {};
  let totalSupplyCurrent = 0;
  let totalPowerDissipated = 0;

  for (const comp of schematic.components) {
    const def = PARTS_BY_TYPE[comp.type];
    if (!def) continue;
    const isActive = activeComps.some((c) => c.id === comp.id);
    const termV: Record<string, number> = {};
    for (const p of def.pins) {
      termV[p.id] = pinVoltages[`${comp.id}.${p.id}`] ?? 0;
    }

    if (!isActive) {
      telemetry[comp.id] = {
        componentId: comp.id,
        voltageAcross: 0,
        currentThrough: 0,
        powerDissipated: 0,
        terminalVoltages: termV,
        currentPct: 0,
        voltagePct: 0,
        powerPct: 0,
        operatingState: comp.failed ? 'FAILED' : 'OPEN',
        statusDetail: comp.failed ? comp.failureReason ?? 'Failed' : 'Not wired into circuit',
      };
      continue;
    }

    let vAcross = 0;
    let iThrough = 0;
    let power = 0;
    let currentPct = 0;
    let voltagePct = 0;
    let powerPct = 0;
    let opState: OperatingState = comp.failed ? 'FAILED' : 'OK';
    let detail = comp.failed ? comp.failureReason ?? 'Failed' : 'Nominal';
    let ccActive = false;
    let ledBrightness = 0;
    let region: TransistorRegion | undefined;
    let motorRpm: number | undefined;
    let motorAngleDeg: number | undefined;
    let motorStalled: boolean | undefined;
    let relayClosed: boolean | undefined;
    let logicLevel: 'HIGH' | 'LOW' | 'INDETERMINATE' | undefined;
    let buzzerActive: boolean | undefined;
    let failedPins: string[] | undefined;
    let pinCurrents: Record<string, number> | undefined;
    let mcuSnap: McuSnapshot | undefined;

    if (comp.type === 'ground') {
      detail = '0.000 V reference';
    } else if (comp.type === 'resistor') {
      vAcross = termV.a - termV.b;
      const r = comp.failed ? R_OPEN : Math.max(1e-4, Number(comp.props.resistance ?? 1000));
      iThrough = vAcross / r;
      power = Math.abs(vAcross * iThrough);
      const pMax = Math.max(1e-4, Number(comp.props.powerRating ?? 0.25));
      powerPct = (power / pMax) * 100;
      voltagePct = (Math.abs(vAcross) / (def.ratings.maxVoltage ?? 250)) * 100;
      totalPowerDissipated += power;
      if (!comp.failed && (powerPct > 100 || voltagePct > 100)) {
        opState = 'OVERLOADED';
        detail = `Power ${power.toFixed(3)} W > ${pMax} W rating`;
      }
    } else if (comp.type === 'potentiometer') {
      vAcross = termV.a - termV.b;
      const rTot = Math.max(1e-2, Number(comp.props.resistance ?? 10000));
      const alpha = Math.max(0, Math.min(100, Number(comp.props.wiper ?? 50))) / 100;
      const r1 = comp.failed ? R_OPEN : Math.max(0.01, rTot * alpha);
      const r2 = comp.failed ? R_OPEN : Math.max(0.01, rTot * (1 - alpha));
      const i1 = (termV.a - termV.wiper) / r1;
      const i2 = (termV.wiper - termV.b) / r2;
      iThrough = Math.abs(i1) >= Math.abs(i2) ? i1 : i2;
      const p1 = (termV.a - termV.wiper) * i1;
      const p2 = (termV.wiper - termV.b) * i2;
      power = Math.abs(p1) + Math.abs(p2);
      const pMax = Math.max(1e-4, Number(comp.props.powerRating ?? 0.25));
      const seg1Pct = (Math.abs(p1) / Math.max(0.05 * pMax, pMax * alpha)) * 100;
      const seg2Pct = (Math.abs(p2) / Math.max(0.05 * pMax, pMax * (1 - alpha))) * 100;
      powerPct = Math.max((power / pMax) * 100, seg1Pct, seg2Pct);
      voltagePct = (Math.abs(vAcross) / (def.ratings.maxVoltage ?? 200)) * 100;
      totalPowerDissipated += power;
      if (!comp.failed && powerPct > 100) {
        opState = 'OVERLOADED';
        detail = `Power ${power.toFixed(3)} W exceeds rating`;
      }
    } else if (comp.type === 'capacitor') {
      vAcross = termV.a - termV.b;
      if (comp.failed) {
        iThrough = vAcross / R_SHORT_FAIL;
        power = Math.abs(vAcross * iThrough);
        state.capCurrents[comp.id] = iThrough;
        state.capVoltages[comp.id] = 0;
      } else {
        const eq = sol.capEqMap.get(comp.id);
        iThrough = eq ? eq.geq * vAcross - eq.ieq : 0;
        const vIdeal = eq ? vAcross - iThrough * eq.esr : vAcross;
        state.capCurrents[comp.id] = iThrough;
        state.capVoltages[comp.id] = vIdeal;
        power = eq ? Math.abs(iThrough * iThrough * eq.esr) : 0;
        totalPowerDissipated += power;

        const vMax = Math.max(0.1, Number(comp.props.maxVoltage ?? 50));
        const isElec = comp.props.kind === 'electrolytic';
        voltagePct = isElec && vAcross < -1.5 ? 120 : (Math.abs(vAcross) / vMax) * 100;
        if (isElec && vAcross < -1.5) {
          opState = 'OVERLOADED';
          detail = `Reverse polarity (${vAcross.toFixed(2)} V) on electrolytic`;
        } else if (voltagePct > 100) {
          opState = 'OVERLOADED';
          detail = `Voltage ${Math.abs(vAcross).toFixed(2)} V > ${vMax} V rating`;
        } else {
          detail = `Vc = ${vIdeal.toFixed(3)} V`;
        }
      }
    } else if (comp.type === 'inductor') {
      vAcross = termV.a - termV.b;
      if (comp.failed) {
        iThrough = vAcross / R_OPEN;
        state.indCurrents[comp.id] = 0;
        state.indVoltages[comp.id] = 0;
      } else {
        const eq = sol.indEqMap.get(comp.id);
        iThrough = eq ? eq.geq * vAcross + eq.ieq : 0;
        const vIdeal = eq ? vAcross - iThrough * eq.dcr : vAcross;
        state.indCurrents[comp.id] = iThrough;
        state.indVoltages[comp.id] = vIdeal;
        power = eq ? Math.abs(iThrough * iThrough * eq.dcr) : 0;
        totalPowerDissipated += power;

        const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 1));
        currentPct = (Math.abs(iThrough) / iMax) * 100;
        if (currentPct > 100) {
          opState = 'OVERLOADED';
          detail = `Current ${Math.abs(iThrough).toFixed(3)} A > ${iMax} A saturation`;
        } else {
          detail = `IL = ${(iThrough * 1000).toFixed(2)} mA`;
        }
      }
    } else if (comp.type === 'spst_switch' || comp.type === 'push_button') {
      vAcross = termV.a - termV.b;
      const closed = !comp.failed && comp.props.closed === true;
      iThrough = vAcross / (closed ? R_SWITCH_CLOSED : R_OPEN);
      power = Math.abs(vAcross * iThrough);
      const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 2));
      currentPct = (Math.abs(iThrough) / iMax) * 100;
      voltagePct = (Math.abs(vAcross) / (def.ratings.maxVoltage ?? 250)) * 100;
      totalPowerDissipated += power;
      if (!comp.failed) {
        if (currentPct > 100) opState = 'OVERLOADED';
        else if (!closed) {
          opState = 'OPEN';
          detail = 'Switch open';
        } else detail = 'Closed';
      }
    } else if (comp.type === 'fuse') {
      vAcross = termV.a - termV.b;
      iThrough = vAcross / (comp.failed ? R_OPEN : R_FUSE_INTACT);
      power = Math.abs(vAcross * iThrough);
      const iMax = Math.max(1e-3, Number(comp.props.currentRating ?? 0.5));
      currentPct = (Math.abs(iThrough) / iMax) * 100;
      totalPowerDissipated += power;
      if (!comp.failed && currentPct > 100) {
        opState = 'OVERLOADED';
        detail = `Overcurrent: ${currentPct.toFixed(0)}% of ${iMax} A rating`;
      }
    } else if (comp.type === 'voltmeter') {
      vAcross = termV.pos - termV.neg;
      iThrough = vAcross / R_VOLTMETER;
      power = Math.abs(vAcross * iThrough);
      voltagePct = (Math.abs(vAcross) / Math.max(1, Number(comp.props.maxVoltage ?? 300))) * 100;
      detail = `Reading ${vAcross.toFixed(3)} V`;
    } else if (comp.type === 'ammeter') {
      vAcross = termV.pos - termV.neg;
      iThrough = vAcross / (comp.failed ? R_OPEN : R_AMMETER);
      power = Math.abs(vAcross * iThrough);
      currentPct = (Math.abs(iThrough) / Math.max(1e-3, Number(comp.props.maxCurrent ?? 5))) * 100;
      totalPowerDissipated += power;
      detail = comp.failed ? comp.failureReason ?? 'Blown' : `Reading ${iThrough.toFixed(4)} A`;
    } else if (comp.type === 'battery') {
      vAcross = termV.pos - termV.neg;
      if (!comp.failed) {
        const br = sol.vSourceBranchIdx.get(comp.id);
        iThrough = br !== undefined ? sol.x[br] : 0;
        power = vAcross * iThrough;
        if (iThrough > 0) totalSupplyCurrent += iThrough;
        currentPct = (Math.abs(iThrough) / Math.max(1e-3, Number(comp.props.maxCurrent ?? 2))) * 100;
        if (currentPct > 100) opState = 'OVERLOADED';
      }
    } else if (comp.type === 'function_gen') {
      vAcross = termV.pos - termV.neg;
      if (comp.props.enabled === false) {
        opState = 'OFF';
        detail = 'Output disabled';
      } else {
        const br = sol.vSourceBranchIdx.get(comp.id);
        iThrough = br !== undefined ? sol.x[br] : 0;
        power = vAcross * iThrough;
        if (iThrough > 0) totalSupplyCurrent += iThrough;
        currentPct = (Math.abs(iThrough) / (def.ratings.maxCurrent ?? 2)) * 100;
        detail = `${String(comp.props.waveform ?? 'sine').toUpperCase()} ${vAcross.toFixed(2)} V`;
      }
    } else if (comp.type === 'bench_supply') {
      vAcross = termV.pos - termV.neg;
      if (comp.props.enabled === false) {
        opState = 'OFF';
        detail = 'Output disabled';
      } else {
        ccActive = benchCcMode.get(comp.id) ?? false;
        const iLim = Math.max(0.001, Number(comp.props.currentLimit ?? 0.5));
        iThrough = ccActive
          ? iLim
          : sol.vSourceBranchIdx.get(comp.id) !== undefined
          ? sol.x[sol.vSourceBranchIdx.get(comp.id)!]
          : 0;
        if (ccActive) {
          opState = 'CC_MODE';
          detail = `CC limit (${(iLim * 1000).toFixed(1)} mA)`;
        } else {
          detail = `CV: ${vAcross.toFixed(3)} V`;
        }
        power = vAcross * iThrough;
        if (iThrough > 0) totalSupplyCurrent += iThrough;
        currentPct = (Math.abs(iThrough) / iLim) * 100;
      }
    } else if (comp.type === 'scope_probe') {
      vAcross = termV.in;
      detail = `CH${comp.props.channel ?? '1'}: ${vAcross.toFixed(3)} V`;
    } else if (comp.type === 'led') {
      vAcross = termV.anode - termV.cathode;
      if (!comp.failed) {
        const nInt = diodeInternalNode.get(comp.id)!;
        const vInt = sol.x[nInt - 1];
        const color = ((comp.props.color as LedColor) || 'red') in LED_MODELS
          ? (comp.props.color as LedColor)
          : 'red';
        const model = LED_MODELS[color];
        iThrough = (vInt - termV.cathode) / model.rs;
        power = Math.max(0, vAcross * iThrough);
        totalPowerDissipated += power;
        const iMax = Math.max(1e-4, Number(comp.props.maxCurrent ?? 0.03));
        const vRevMax = def.ratings.maxVoltage ?? 5;
        currentPct = (Math.max(0, iThrough) / iMax) * 100;
        voltagePct = vAcross < 0 ? (Math.abs(vAcross) / vRevMax) * 100 : 0;
        powerPct = (power / (def.ratings.maxPower ?? 0.1)) * 100;
        ledBrightness = iThrough < 0.0005 ? 0 : Math.min(1.2, Math.pow(iThrough / 0.02, 0.75));
        if (currentPct > 100 || voltagePct > 100) {
          opState = 'OVERLOADED';
        } else if (vAcross > 0.3 && iThrough < 0.001) {
          opState = 'UNDERDRIVEN';
          detail = `UNDERDRIVEN: ${(iThrough * 1e6).toFixed(1)} µA (< 1 mA)`;
        }
      }
    } else if (
      comp.type === 'signal_diode' ||
      comp.type === 'rectifier_diode' ||
      comp.type === 'zener_diode'
    ) {
      vAcross = termV.anode - termV.cathode;
      if (comp.failed) {
        iThrough = vAcross / R_SHORT_FAIL;
        power = Math.abs(vAcross * iThrough);
      } else {
        const nInt = diodeInternalNode.get(comp.id)!;
        const vInt = sol.x[nInt - 1];
        const params = getDiodeModelParams(comp);
        iThrough = (vInt - termV.cathode) / params.rs;
        power = Math.abs(vAcross * iThrough);
        totalPowerDissipated += power;

        const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? def.ratings.maxCurrent ?? 0.2));
        const vRevMax = Number(comp.props.maxReverseVoltage ?? def.ratings.maxVoltage ?? 1000);
        const pMax = Math.max(1e-3, Number(comp.props.maxPower ?? def.ratings.maxPower ?? 0.5));
        currentPct = (Math.abs(iThrough) / iMax) * 100;
        powerPct = (power / pMax) * 100;
        voltagePct =
          comp.type === 'zener_diode'
            ? 0
            : vAcross < 0
            ? (Math.abs(vAcross) / vRevMax) * 100
            : 0;

        if (currentPct > 100 || voltagePct > 100 || powerPct > 100) {
          opState = 'OVERLOADED';
          detail =
            voltagePct > 100
              ? `Reverse PIV ${Math.abs(vAcross).toFixed(1)} V > ${vRevMax} V max`
              : `Overload (${(Math.abs(iThrough) * 1000).toFixed(1)} mA / ${power.toFixed(2)} W)`;
        } else if (comp.type === 'zener_diode') {
          const vz = params.zenerVoltage ?? 5.1;
          if (iThrough < -0.0002) {
            detail = `Regulating Zener (V_KA=${(-vAcross).toFixed(2)} V, Iz=${(-iThrough * 1000).toFixed(2)} mA)`;
          } else if (vAcross < -0.85 * vz && vAcross > -vz * 1.05 && Math.abs(iThrough) < 0.0002) {
            opState = 'UNDERDRIVEN';
            detail = `UNDERDRIVEN: knee current ${(Math.abs(iThrough) * 1e6).toFixed(1)} µA (< 0.2 mA)`;
          } else if (vAcross > 0.45) {
            detail = `Forward conducting (Vf=${vAcross.toFixed(2)} V)`;
          } else {
            detail = `Blocking (V_KA=${(-vAcross).toFixed(2)} V < Vz=${vz} V)`;
          }
        } else if (vAcross > 0.1 && vAcross < 0.45 && iThrough < 1e-4) {
          opState = 'UNDERDRIVEN';
          detail = `Below forward knee (${vAcross.toFixed(2)} V < ~0.6 V)`;
        } else if (iThrough >= 1e-4) {
          detail = `Conducting (${(iThrough * 1000).toFixed(2)} mA, Vf=${vAcross.toFixed(2)} V)`;
        } else {
          detail = `Reverse blocking (${vAcross.toFixed(2)} V)`;
        }
      }
    } else if (comp.type === 'npn_bjt' || comp.type === 'pnp_bjt') {
      const pol = comp.type === 'npn_bjt' ? 1 : -1;
      vAcross = pol * (termV.collector - termV.emitter);
      if (comp.failed) {
        iThrough = vAcross / R_SHORT_FAIL;
        power = Math.abs(vAcross * iThrough);
        region = 'CUTOFF';
      } else {
        const beta = Math.max(5, Number(comp.props.beta ?? 100));
        const vbe = pol * (termV.base - termV.emitter);
        const vbc = pol * (termV.base - termV.collector);
        const ev = evalBjt(vbe, vbc, beta, GMIN_DEFAULT);
        iThrough = pol * ev.ic;
        power = Math.max(0, vAcross * ev.ic + vbe * ev.ib);
        totalPowerDissipated += power;
        region = ev.region;

        const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 0.5));
        const vMax = Math.max(1, Number(comp.props.maxVoltage ?? 40));
        const pMax = Math.max(1e-3, Number(comp.props.maxPower ?? 0.625));
        currentPct = (Math.abs(ev.ic) / iMax) * 100;
        voltagePct = (Math.max(0, vAcross) / vMax) * 100;
        powerPct = (power / pMax) * 100;

        if (currentPct > 100 || voltagePct > 100 || powerPct > 100) {
          opState = 'OVERLOADED';
          detail = `${region} · Overload (${power.toFixed(2)} W / ${(Math.abs(ev.ic) * 1000).toFixed(1)} mA)`;
        } else {
          detail = buildTransistorDetail(comp.type, { voltageAcross: vAcross, currentThrough: iThrough }, region);
        }
      }
    } else if (comp.type === 'n_mosfet' || comp.type === 'p_mosfet') {
      const pol = comp.type === 'n_mosfet' ? 1 : -1;
      vAcross = pol * (termV.drain - termV.source);
      if (comp.failed) {
        iThrough = vAcross / R_SHORT_FAIL;
        power = Math.abs(vAcross * iThrough);
        region = 'CUTOFF';
      } else {
        const vth = Math.max(0.2, Number(comp.props.vth ?? 2.0));
        const kp = Math.max(0.005, Number(comp.props.kp ?? 1.2));
        const vgs = pol * (termV.gate - termV.source);
        const ev = evalMosfet(vgs, vAcross, vth, kp, GMIN_DEFAULT);
        iThrough = pol * ev.idTotal;
        power = Math.max(0, vAcross * ev.idTotal);
        totalPowerDissipated += power;
        region = ev.region;

        const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 5));
        const vMax = Math.max(1, Number(comp.props.maxVoltage ?? 60));
        const pMax = Math.max(1e-3, Number(comp.props.maxPower ?? 2));
        currentPct = (Math.abs(ev.idTotal) / iMax) * 100;
        voltagePct = (Math.abs(vAcross) / vMax) * 100;
        powerPct = (power / pMax) * 100;

        if (currentPct > 100 || voltagePct > 100 || powerPct > 100) {
          opState = 'OVERLOADED';
          detail = `${region} · Overload (${Math.abs(ev.idTotal).toFixed(2)} A / ${power.toFixed(2)} W)`;
        } else {
          detail = buildTransistorDetail(comp.type, { voltageAcross: vAcross, currentThrough: iThrough }, region);
        }
      }
    } else if (comp.type === 'op_amp') {
      vAcross = termV.out - termV.vee;
      const vSpan = termV.vcc - termV.vee;
      if (!comp.failed) {
        const aol = Math.max(100, Number(comp.props.gain ?? 100000));
        const vMid = 0.5 * (termV.vcc + termV.vee);
        const vSwing = Math.max(0.05, 0.5 * Math.max(0, vSpan) - 0.1);
        const u = Math.max(-25, Math.min(25, (aol * (termV.in_pos - termV.in_neg)) / vSwing));
        const vTarget = vSpan < 0.5 ? termV.vee : vMid + vSwing * Math.tanh(u);
        iThrough = (vTarget - termV.out) / 50;
        power = Math.abs(vSpan * 1e-3) + Math.abs((termV.out - vMid) * iThrough);
        totalPowerDissipated += power;

        const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 0.04));
        const vMax = Math.max(5, Number(comp.props.maxVoltage ?? 36));
        currentPct = (Math.abs(iThrough) / iMax) * 100;
        voltagePct = (Math.max(0, vSpan) / vMax) * 100;
        powerPct = (power / 0.5) * 100;

        if (vSpan < 0.5) {
          opState = 'UNDERDRIVEN';
          detail = `Supply rails too low (Vcc-Vee=${vSpan.toFixed(2)} V)`;
        } else if (currentPct > 100 || voltagePct > 100) {
          opState = 'OVERLOADED';
          detail = 'Output/supply rating exceeded';
        } else if (Math.abs(termV.out - termV.vcc) < 0.25 || Math.abs(termV.out - termV.vee) < 0.25) {
          detail = `Rail-clipped at Vout=${termV.out.toFixed(2)} V`;
        } else {
          detail = `Linear Vout=${termV.out.toFixed(3)} V`;
        }
      }
    } else if (comp.type === 'logic_gate') {
      vAcross = termV.out;
      if (!comp.failed) {
        const gateType = (comp.props.gateType as LogicGateKind) || 'AND';
        const family = (comp.props.logicFamily as LogicFamily) || 'cmos_5v';
        const ev = evalLogicGate(gateType, family, termV.in_a, termV.in_b);
        iThrough = (ev.vTarget - termV.out) / 50;
        power = Math.abs(iThrough * iThrough * 50);
        totalPowerDissipated += power;
        logicLevel = ev.logicLevel;
        const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 0.05));
        currentPct = (Math.abs(iThrough) / iMax) * 100;
        if (currentPct > 100) {
          opState = 'OVERLOADED';
          detail = `Output I ${(Math.abs(iThrough) * 1000).toFixed(1)} mA > ${(iMax * 1000).toFixed(0)} mA`;
        } else if (ev.inputIndeterminate) {
          opState = 'UNDERDRIVEN';
          detail = `${gateType}: input indeterminate -> ${logicLevel} (${termV.out.toFixed(2)} V)`;
        } else {
          detail = `${gateType} output ${logicLevel} (${termV.out.toFixed(2)} V)`;
        }
      }
    } else if (comp.type === 'dc_motor') {
      vAcross = termV.pos - termV.neg;
      if (comp.failed) {
        state.motorOmega[comp.id] = 0;
        state.motorCurrent[comp.id] = 0;
        state.motorVoltage[comp.id] = 0;
        state.motorStalled[comp.id] = false;
      } else {
        const params = getMotorParams(comp);
        const eq = sol.motorEqMap.get(comp.id);
        iThrough = eq ? eq.geq * vAcross + eq.ieq : 0;
        const vInd = eq ? vAcross - iThrough * eq.ra - eq.eb : 0;

        const omegaPrev = state.motorOmega[comp.id] ?? 0;
        const torqueMotor = params.ke * iThrough;
        const totalFriction = params.tCoulomb + params.tLoad;
        let omegaNew = omegaPrev;
        let stalled = false;

        if (Math.abs(omegaPrev) < 1e-3 && Math.abs(torqueMotor) <= totalFriction) {
          omegaNew = 0;
          stalled = Math.abs(vAcross) > 0.05;
        } else {
          const dir = Math.abs(omegaPrev) > 0.05 ? Math.sign(omegaPrev) : Math.sign(torqueMotor);
          omegaNew =
            (params.j * omegaPrev + acceptedDt * (torqueMotor - dir * totalFriction)) /
            (params.j + acceptedDt * params.b);
          if (omegaPrev * omegaNew < 0 && Math.abs(torqueMotor) <= totalFriction) {
            omegaNew = 0;
          }
          stalled = Math.abs(omegaNew) < 1e-3 && Math.abs(vAcross) > 0.05;
        }

        const avgOmega = 0.5 * (omegaPrev + omegaNew);
        const prevAngle = state.motorAngleDeg[comp.id] ?? 0;
        const angleDeg = (((prevAngle + (avgOmega * acceptedDt * 180) / Math.PI) % 360) + 360) % 360;

        state.motorOmega[comp.id] = omegaNew;
        state.motorCurrent[comp.id] = iThrough;
        state.motorVoltage[comp.id] = vInd;
        state.motorAngleDeg[comp.id] = angleDeg;
        state.motorStalled[comp.id] = stalled;

        const mTel = finalizeMotorTelemetry(
          comp,
          vAcross,
          iThrough,
          omegaNew,
          angleDeg,
          stalled,
          def.ratings.maxVoltage ?? 12
        );
        power = mTel.power;
        currentPct = mTel.currentPct;
        voltagePct = mTel.voltagePct;
        powerPct = mTel.powerPct;
        opState = mTel.opState;
        detail = mTel.detail;
        motorRpm = mTel.motorRpm;
        motorAngleDeg = mTel.motorAngleDeg;
        motorStalled = mTel.motorStalled;
        totalPowerDissipated += power;
      }
    } else if (comp.type === 'relay') {
      const vCoil = termV.coil_a - termV.coil_b;
      vAcross = vCoil;
      const rCoil = comp.failed ? R_OPEN : Math.max(10, Number(comp.props.coilResistance ?? 120));
      const iCoil = vCoil / rCoil;
      const pullIn = Math.max(0.2, Number(comp.props.pullInVoltage ?? 3.5));
      const isClosed = !comp.failed && (state.relayClosed[comp.id] ?? false);
      const iContact = (termV.com - (isClosed ? termV.no : termV.nc)) / R_SWITCH_CLOSED;
      iThrough = iCoil;
      power = Math.abs(vCoil * iCoil) + Math.abs(iContact * iContact * R_SWITCH_CLOSED);
      totalPowerDissipated += power;
      relayClosed = isClosed;

      const iMax = Math.max(0.1, Number(comp.props.maxCurrent ?? 5));
      const vMax = Math.max(1, Number(comp.props.maxVoltage ?? 12));
      currentPct = (Math.abs(iContact) / iMax) * 100;
      voltagePct = (Math.abs(vCoil) / vMax) * 100;

      if (!comp.failed) {
        if (currentPct > 100 || voltagePct > 100) {
          opState = 'OVERLOADED';
          detail =
            voltagePct > 100
              ? `Coil ${Math.abs(vCoil).toFixed(1)} V > ${vMax} V max`
              : `Contact I > ${iMax} A max`;
        } else if (!isClosed && Math.abs(vCoil) > 0.2 && Math.abs(vCoil) < pullIn) {
          opState = 'UNDERDRIVEN';
          detail = `Coil underdriven (${Math.abs(vCoil).toFixed(2)} V < ${pullIn} V pull-in) · NC`;
        } else {
          detail = isClosed
            ? `Energized (COM→NO, Vcoil=${Math.abs(vCoil).toFixed(2)} V)`
            : `De-energized (COM→NC, Vcoil=${Math.abs(vCoil).toFixed(2)} V)`;
        }
      }
    } else if (comp.type === 'buzzer') {
      vAcross = termV.pos - termV.neg;
      const r = comp.failed ? R_OPEN : Math.max(10, Number(comp.props.resistance ?? 120));
      iThrough = vAcross / r;
      power = Math.abs(vAcross * iThrough);
      totalPowerDissipated += power;
      const vMin = Math.max(0.2, Number(comp.props.minVoltage ?? 2.0));
      const vMax = Math.max(1, Number(comp.props.maxVoltage ?? 12));
      const freq = Number(comp.props.frequency ?? 2400);
      voltagePct = vAcross < -5 ? 120 : (Math.max(0, vAcross) / vMax) * 100;
      currentPct = (Math.abs(iThrough) / (def.ratings.maxCurrent ?? 0.15)) * 100;

      if (!comp.failed) {
        if (voltagePct > 100 || currentPct > 100) {
          opState = 'OVERLOADED';
          buzzerActive = false;
          detail = `Overvoltage (${vAcross.toFixed(1)} V > ${vMax} V max)`;
        } else if (vAcross >= vMin) {
          buzzerActive = true;
          detail = `Active (${freq} Hz @ ${vAcross.toFixed(2)} V)`;
        } else if (vAcross > 0.05) {
          opState = 'UNDERDRIVEN';
          buzzerActive = false;
          detail = `Silent (${vAcross.toFixed(2)} V < ${vMin} V threshold)`;
        } else {
          buzzerActive = false;
          detail = vAcross < -0.1 ? 'Reverse biased (silent)' : 'Silent (0 V)';
        }
      } else {
        buzzerActive = false;
      }
    } else if (comp.type === 'rv32i_mcu' || comp.type === 'mcs51_mcu') {
      const vSupply = termV.vcc - termV.gnd;
      vAcross = vSupply;
      const rt = syncMcuRuntime(comp, state);
      const stUsed = mcuStepTargets.get(comp.id);
      const rQuiescent = stUsed?.sleeping ? 50000 : 2000;
      const rPin = Math.max(5, Number(comp.props.pinResistance ?? 100));
      const vMax = Math.max(1, Number(comp.props.maxVoltage ?? def.ratings.maxVoltage ?? 6.0));
      const vBor = Math.max(0.5, Number(comp.props.vBrownOut ?? 2.7));
      const iPinMax = Math.max(1e-3, Number(comp.props.maxPinCurrent ?? 0.025));

      const pCurr: Record<string, number> = {
        a0: (termV.gnd - termV.a0) / 1e7,
        a1: (termV.gnd - termV.a1) / 1e7,
        rx: (termV.gnd - termV.rx) / 1e7,
      };
      let iVccSrc = comp.failed ? vSupply / R_OPEN : vSupply / rQuiescent;
      let iGndSink = comp.failed ? vSupply / R_OPEN : vSupply / rQuiescent;
      let maxPinRatio = 0;
      let overloadedPin = '';
      let pinBurnedThisStep = false;

      const ioIds = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'tx'];
      for (let idx = 0; idx < ioIds.length; idx++) {
        const pid = ioIds[idx];
        const vP = termV[pid] ?? 0;
        const target = stUsed?.targets.find((t) => t.pinId === pid);
        const alreadyBurnt = rt.failedPins.has(pid);
        let iOut = 0;
        if (comp.failed || alreadyBurnt || !target || target.mode === 'hiz') {
          if (!comp.failed && !alreadyBurnt && idx < 8 && stUsed?.gpioPu && ((stUsed.gpioPu >>> idx) & 1)) {
            iOut = (termV.vcc - vP) / 10000;
            iVccSrc += iOut;
          } else {
            iOut = (termV.gnd - vP) / 1e7;
            iGndSink -= iOut;
          }
        } else if (target.mode === 'high' || (target.mode === 'pwm' && target.instantHigh)) {
          iOut = (termV.vcc - vP) / rPin;
          iVccSrc += iOut;
        } else {
          iOut = (termV.gnd - vP) / rPin;
          iGndSink -= iOut;
        }
        pCurr[pid] = iOut;

        if (!comp.failed && !alreadyBurnt && failureMode !== 'off') {
          const pinRatio = Math.abs(iOut) / iPinMax;
          if (pinRatio > 1.0) {
            if (pinRatio > maxPinRatio) {
              maxPinRatio = pinRatio;
              overloadedPin = pid.toUpperCase();
            }
            const excess = pinRatio - 1.0;
            const rate = 0.8 * Math.pow(excess, 1.35) + 0.4 * excess;
            const nextE = (rt.pinThermalEnergy[pid] ?? 0) + rate * acceptedDt;
            rt.pinThermalEnergy[pid] = nextE;

            if (nextE >= 1.0 && failureMode === 'realistic') {
              rt.failedPins.add(pid);
              pinBurnedThisStep = true;
              mcuEvents.push({
                id: nextMcuEventId(),
                simTimeMs: state.simTimeSec * 1000,
                severity: 'error',
                componentId: comp.id,
                componentRef: comp.ref,
                message: `${comp.ref} pin ${pid.toUpperCase()} FAILED: current ${(Math.abs(iOut) * 1000).toFixed(1)} mA exceeded ${(iPinMax * 1000).toFixed(0)} mA limit`,
              });
            } else if (!rt.pinWarnedOverload[pid]) {
              rt.pinWarnedOverload[pid] = true;
              mcuEvents.push({
                id: nextMcuEventId(),
                simTimeMs: state.simTimeSec * 1000,
                severity: 'warning',
                componentId: comp.id,
                componentRef: comp.ref,
                message: `${comp.ref} pin ${pid.toUpperCase()} OVERLOADED: ${(Math.abs(iOut) * 1000).toFixed(1)} mA > ${(iPinMax * 1000).toFixed(0)} mA`,
              });
            }
          } else {
            rt.pinThermalEnergy[pid] = (rt.pinThermalEnergy[pid] ?? 0) * Math.exp(-acceptedDt / 0.6);
            rt.pinWarnedOverload[pid] = false;
          }
        }
      }

      if (pinBurnedThisStep) {
        rt.pinTargets = rt.core.getPinTargets(rt.failedPins);
        state.beStepsRemaining = 2;
        state.dt = DT_MIN;
      }

      pCurr.vcc = -iVccSrc;
      pCurr.gnd = iGndSink;
      pinCurrents = pCurr;
      failedPins = Array.from(rt.failedPins);
      mcuSnap = rt.core.getSnapshot();

      iThrough = iVccSrc;
      power = Math.max(0, vSupply * (vSupply / rQuiescent)) + ioIds.reduce((sum, pid) => {
        const i = Math.abs(pCurr[pid] ?? 0);
        return sum + i * i * rPin;
      }, 0);
      totalPowerDissipated += power;

      voltagePct = vSupply < -0.3 ? 120 : (Math.max(0, vSupply) / vMax) * 100;
      currentPct = (Math.abs(iVccSrc) / Math.max(0.01, def.ratings.maxCurrent ?? 0.15)) * 100;
      powerPct = (power / Math.max(0.05, def.ratings.maxPower ?? 0.75)) * 100;

      if (!comp.failed) {
        if (voltagePct > 100 || vSupply < -0.3) {
          opState = 'OVERLOADED';
          detail = `Supply Vcc=${vSupply.toFixed(2)} V outside 0–${vMax} V rating`;
        } else if (maxPinRatio > 1.0) {
          opState = 'OVERLOADED';
          detail = `Pin ${overloadedPin} overcurrent (${(maxPinRatio * iPinMax * 1000).toFixed(1)} mA > ${(iPinMax * 1000).toFixed(0)} mA)`;
        } else if (vSupply < vBor) {
          opState = 'UNDERDRIVEN';
          detail = `BROWN-OUT (Vcc ${vSupply.toFixed(2)} V < ${vBor.toFixed(2)} V)`;
        } else if (rt.core.sleeping) {
          opState = 'OK';
          detail = `SLEEP (${rt.arch.toUpperCase()} · cyc=${rt.core.cycles})`;
        } else if (rt.core.halted) {
          opState = 'UNDERDRIVEN';
          detail = rt.assembleResult.ok ? 'HALTED' : `Assemble Error (line ${rt.assembleResult.errors[0]?.line ?? 1})`;
        } else {
          opState = 'OK';
          detail = `RUN PC=0x${mcuSnap.pc.toString(16).padStart(4, '0').toUpperCase()} (${rt.core.cycles} cyc)`;
        }
      }
    }

    telemetry[comp.id] = {
      componentId: comp.id,
      voltageAcross: vAcross,
      currentThrough: iThrough,
      powerDissipated: power,
      terminalVoltages: termV,
      currentPct,
      voltagePct,
      powerPct,
      operatingState: opState,
      statusDetail: detail,
      ccModeActive: ccActive,
      ledBrightness,
      region,
      motorRpm,
      motorAngleDeg,
      motorStalled,
      relayClosed,
      logicLevel,
      buzzerActive,
      failedPins,
      pinCurrents,
      mcu: mcuSnap,
    };
  }

  const solverResult: SolverResult = {
    ok: true,
    diagnostics: preDiags,
    nets: graph.nets,
    pinVoltages,
    pinNetIds: graph.pinNetIds,
    pinNetNames: graph.pinNetNames,
    telemetry,
    totalSupplyCurrent,
    totalPowerDissipated,
    iterations: totalIters,
    solveTimeMs: performance.now() - t0,
  };

  // Thermal / failure tick
  const simTimeMs = state.simTimeSec * 1000;
  const thermalStep = stepThermalModel(
    schematic.components,
    solverResult,
    state.thermalStates,
    simTimeMs,
    acceptedDt,
    failureMode
  );
  state.thermalStates = thermalStep.updatedStates;

  if (thermalStep.newlyFailedIds.length > 0) {
    state.beStepsRemaining = 2;
    state.dt = DT_MIN;
  }

  // Sample 4 scope channels
  const probeSamples: [number, number, number, number] = [NaN, NaN, NaN, NaN];
  for (const ch of [1, 2, 3, 4] as ScopeChannelId[]) {
    const target = probeTargets.find((p) => p.channel === ch);
    if (target) {
      probeSamples[ch - 1] = getProbeVoltage(
        target,
        schematic,
        pinVoltages,
        graph.nets,
        graph.pinNetIds,
        state.cachedWireById
      );
    }
  }

  return {
    solverResult,
    newlyFailedIds: thermalStep.newlyFailedIds,
    newEvents: [...mcuEvents, ...thermalStep.newEvents],
    probeSamples,
    dtUsed: acceptedDt,
  };
}
