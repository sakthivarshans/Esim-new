import {
  buildTransistorDetail,
  computeSteadyStateMotor,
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
import type { McuPinTarget, McuSnapshot } from '../cpu/types';
import { LED_MODELS, PARTS_BY_TYPE } from './partsCatalog';
import type {
  CircuitSchematic,
  ComponentInstance,
  DiagnosticMessage,
  LedColor,
  LogicFamily,
  LogicGateKind,
  NetInfo,
  OperatingState,
  PartTelemetry,
  PinDef,
  SolverResult,
  TransistorRegion,
  WirePoint,
} from './types';

export interface McuDcOverride {
  pinTargets: McuPinTarget[];
  failedPins?: Set<string>;
  sleeping?: boolean;
  gpioPu?: number;
  snapshot?: McuSnapshot;
}

export { GMIN_DEFAULT, pnjlim, R_OPEN, R_SHORT_FAIL, VT };
export const R_SWITCH_CLOSED = 0.01;
export const R_FUSE_INTACT = 0.05;
export const R_VOLTMETER = 1e7; // 10 MOhm
export const R_AMMETER = 0.01; // 10 mOhm
export const R_BENCH_SENSE = 0.01;

export function evalFunctionGenVoltage(comp: ComponentInstance, tSec: number): number {
  const wf = String(comp.props.waveform ?? 'sine');
  const freq = Math.max(0.01, Number(comp.props.frequency ?? 1000));
  const amp = Number(comp.props.amplitude ?? 2.5);
  const offset = Number(comp.props.offset ?? 2.5);
  const duty = Math.max(0.05, Math.min(0.95, Number(comp.props.dutyCycle ?? 50) / 100));
  const phase = ((tSec * freq) % 1 + 1) % 1;

  if (wf === 'square') {
    return offset + (phase < duty ? amp : -amp);
  }
  if (wf === 'triangle') {
    return offset + amp * (phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase);
  }
  return offset + amp * Math.sin(2 * Math.PI * freq * tSec);
}

export function getPinWorldPos(comp: ComponentInstance, pin: PinDef): WirePoint {
  let dx = pin.dx;
  let dy = pin.dy;
  if (comp.flipX) dx = -dx;
  if (comp.flipY) dy = -dy;

  let rx = dx;
  let ry = dy;
  switch (comp.rotation) {
    case 90:
      rx = -dy;
      ry = dx;
      break;
    case 180:
      rx = -dx;
      ry = -dy;
      break;
    case 270:
      rx = dy;
      ry = -dx;
      break;
    default:
      break;
  }

  return {
    x: Math.round(comp.x + rx),
    y: Math.round(comp.y + ry),
  };
}

function pointOnSegment(p: WirePoint, a: WirePoint, b: WirePoint, tol = 1): boolean {
  const minX = Math.min(a.x, b.x) - tol;
  const maxX = Math.max(a.x, b.x) + tol;
  const minY = Math.min(a.y, b.y) - tol;
  const maxY = Math.max(a.y, b.y) + tol;
  if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) {
    return Math.hypot(p.x - a.x, p.y - a.y) <= tol;
  }
  const dist = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
  return dist <= tol;
}

function pointOnWire(p: WirePoint, points: WirePoint[]): boolean {
  for (let i = 0; i < points.length - 1; i++) {
    if (pointOnSegment(p, points[i], points[i + 1])) return true;
  }
  return false;
}

class UnionFind {
  parent: Int32Array;
  constructor(n: number) {
    this.parent = new Int32Array(n);
    for (let i = 0; i < n; i++) this.parent[i] = i;
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

export interface PinEntry {
  key: string;
  comp: ComponentInstance;
  pin: PinDef;
  pos: WirePoint;
  ufIdx: number;
  wired: boolean;
}

export interface NetGraph {
  pinEntries: PinEntry[];
  pinByKey: Map<string, PinEntry>;
  pinNetIds: Record<string, number>;
  pinNetNames: Record<string, string>;
  nets: NetInfo[];
  hasGround: boolean;
  groundPinCount: number;
  numNonGroundNets: number;
}

export function buildNetGraph(schematic: CircuitSchematic): NetGraph {
  const pinEntries: PinEntry[] = [];
  const pinByKey = new Map<string, PinEntry>();

  for (const comp of schematic.components) {
    const def = PARTS_BY_TYPE[comp.type];
    if (!def) continue;
    for (const pin of def.pins) {
      const pos = getPinWorldPos(comp, pin);
      const key = `${comp.id}.${pin.id}`;
      const entry: PinEntry = {
        key,
        comp,
        pin,
        pos,
        ufIdx: pinEntries.length,
        wired: false,
      };
      pinEntries.push(entry);
      pinByKey.set(key, entry);
    }
  }

  const numPins = pinEntries.length;
  const numWires = schematic.wires.length;
  const uf = new UnionFind(numPins + numWires);

  const coordMap = new Map<string, number>();
  for (const pe of pinEntries) {
    const ck = `${pe.pos.x},${pe.pos.y}`;
    const existing = coordMap.get(ck);
    if (existing !== undefined) {
      uf.union(existing, pe.ufIdx);
      pe.wired = true;
      pinEntries[existing].wired = true;
    } else {
      coordMap.set(ck, pe.ufIdx);
    }
  }

  for (let wi = 0; wi < numWires; wi++) {
    const wire = schematic.wires[wi];
    const wUf = numPins + wi;
    if (wire.from) {
      const pe = pinByKey.get(`${wire.from.componentId}.${wire.from.pinId}`);
      if (pe) {
        uf.union(pe.ufIdx, wUf);
        pe.wired = true;
      }
    }
    if (wire.to) {
      const pe = pinByKey.get(`${wire.to.componentId}.${wire.to.pinId}`);
      if (pe) {
        uf.union(pe.ufIdx, wUf);
        pe.wired = true;
      }
    }
    if (wire.points.length >= 2) {
      for (const pe of pinEntries) {
        if (pointOnWire(pe.pos, wire.points)) {
          uf.union(pe.ufIdx, wUf);
          pe.wired = true;
        }
      }
    }
  }

  for (let i = 0; i < numWires; i++) {
    const wA = schematic.wires[i];
    if (wA.points.length < 2) continue;
    const endA1 = wA.points[0];
    const endA2 = wA.points[wA.points.length - 1];
    for (let j = i + 1; j < numWires; j++) {
      const wB = schematic.wires[j];
      if (wB.points.length < 2) continue;
      const endB1 = wB.points[0];
      const endB2 = wB.points[wB.points.length - 1];
      if (
        pointOnWire(endA1, wB.points) ||
        pointOnWire(endA2, wB.points) ||
        pointOnWire(endB1, wA.points) ||
        pointOnWire(endB2, wA.points)
      ) {
        uf.union(numPins + i, numPins + j);
      }
    }
  }

  const groundPins = pinEntries.filter((p) => p.comp.type === 'ground');
  let groundRoot = -1;
  if (groundPins.length > 0) {
    groundRoot = uf.find(groundPins[0].ufIdx);
    for (let i = 1; i < groundPins.length; i++) {
      uf.union(groundRoot, groundPins[i].ufIdx);
    }
    groundRoot = uf.find(groundRoot);
  }

  const rootToNetId = new Map<number, number>();
  if (groundRoot >= 0) {
    rootToNetId.set(groundRoot, 0);
  }

  let nextNetId = 1;
  const pinNetIds: Record<string, number> = {};
  const netPinsMap = new Map<number, PinEntry[]>();

  for (const pe of pinEntries) {
    const r = uf.find(pe.ufIdx);
    let netId = rootToNetId.get(r);
    if (netId === undefined) {
      netId = nextNetId++;
      rootToNetId.set(r, netId);
    }
    pinNetIds[pe.key] = netId;
    const list = netPinsMap.get(netId);
    if (list) list.push(pe);
    else netPinsMap.set(netId, [pe]);
  }

  const nets: NetInfo[] = [];
  const pinNetNames: Record<string, string> = {};

  for (const [netId, pins] of netPinsMap.entries()) {
    const name = netId === 0 ? 'GND' : `N${netId}`;
    for (const p of pins) {
      pinNetNames[p.key] = name;
    }
    nets.push({
      id: netId,
      name,
      voltage: 0,
      pinKeys: pins.map((p) => p.key),
    });
  }

  nets.sort((a, b) => a.id - b.id);

  return {
    pinEntries,
    pinByKey,
    pinNetIds,
    pinNetNames,
    nets,
    hasGround: groundPins.length > 0,
    groundPinCount: groundPins.length,
    numNonGroundNets: nextNetId - 1,
  };
}

export function getCompNet(graph: NetGraph, compId: string, pinId: string): number {
  return graph.pinNetIds[`${compId}.${pinId}`] ?? -1;
}

export function describeNet(graph: NetGraph, netId: number): string {
  const net = graph.nets.find((n) => n.id === netId);
  if (!net) return `N${netId}`;
  const labels = net.pinKeys
    .map((k) => {
      const pe = graph.pinByKey.get(k);
      return pe ? `${pe.comp.ref}.${pe.pin.name}` : k;
    })
    .slice(0, 4);
  if (labels.length === 0) return net.name;
  return `${net.name} (between ${labels.join(' & ')})`;
}

export function getConductingEdges(comp: ComponentInstance, isTransient: boolean): [string, string][] {
  if (comp.failed) {
    const def = PARTS_BY_TYPE[comp.type];
    if (!def) return [];
    if (def.ratings.failureBehavior === 'open') return [];
    if (def.ratings.failureBehavior === 'short') {
      if (comp.type === 'capacitor') return [['a', 'b']];
      if (
        comp.type === 'signal_diode' ||
        comp.type === 'rectifier_diode' ||
        comp.type === 'zener_diode'
      ) {
        return [['anode', 'cathode']];
      }
      if (comp.type === 'npn_bjt' || comp.type === 'pnp_bjt') {
        return [['collector', 'emitter']];
      }
      if (comp.type === 'n_mosfet' || comp.type === 'p_mosfet') {
        return [['drain', 'source']];
      }
      return [];
    }
  }
  switch (comp.type) {
    case 'ground':
    case 'scope_probe':
      return [];
    case 'resistor':
    case 'fuse':
    case 'inductor':
      return [['a', 'b']];
    case 'capacitor':
      return isTransient ? [['a', 'b']] : [];
    case 'voltmeter':
    case 'ammeter':
    case 'dc_motor':
    case 'buzzer':
      return [['pos', 'neg']];
    case 'battery':
      return [['pos', 'neg']];
    case 'bench_supply':
    case 'function_gen':
      return comp.props.enabled === false ? [] : [['pos', 'neg']];
    case 'potentiometer':
      return [
        ['a', 'wiper'],
        ['wiper', 'b'],
      ];
    case 'spst_switch':
    case 'push_button':
      return comp.props.closed === true ? [['a', 'b']] : [];
    case 'led':
    case 'signal_diode':
    case 'rectifier_diode':
    case 'zener_diode':
      return [['anode', 'cathode']];
    case 'npn_bjt':
    case 'pnp_bjt':
      return [
        ['base', 'emitter'],
        ['collector', 'emitter'],
        ['base', 'collector'],
      ];
    case 'n_mosfet':
    case 'p_mosfet':
      return [
        ['drain', 'source'],
        ['gate', 'source'],
      ];
    case 'op_amp':
      return [
        ['in_pos', 'in_neg'],
        ['in_pos', 'vee'],
        ['vcc', 'vee'],
        ['out', 'vee'],
      ];
    case 'logic_gate':
      return comp.props.gateType === 'NOT'
        ? [['in_a', 'out']]
        : [
            ['in_a', 'out'],
            ['in_b', 'out'],
          ];
    case 'relay':
      return [
        ['coil_a', 'coil_b'],
        ['com', 'no'],
        ['com', 'nc'],
      ];
    case 'rv32i_mcu':
    case 'mcs51_mcu':
      return [
        ['vcc', 'gnd'],
        ['a0', 'gnd'],
        ['a1', 'gnd'],
        ['rx', 'gnd'],
        ['tx', 'gnd'],
        ['p0', 'gnd'],
        ['p1', 'gnd'],
        ['p2', 'gnd'],
        ['p3', 'gnd'],
        ['p4', 'gnd'],
        ['p5', 'gnd'],
        ['p6', 'gnd'],
        ['p7', 'gnd'],
      ];
  }
}

export function runPreChecks(
  schematic: CircuitSchematic,
  graph: NetGraph,
  isTransient = false
): DiagnosticMessage[] {
  const diagnostics: DiagnosticMessage[] = [];
  if (schematic.components.length === 0) return diagnostics;

  const circuitLabel = schematic.name?.trim() ? `"${schematic.name}"` : 'This circuit';

  if (!graph.hasGround) {
    diagnostics.push({
      severity: 'error',
      code: 'NO_GROUND',
      message: `${circuitLabel} has no ground reference. Add a Ground component and connect it to the circuit so node voltages are defined.`,
    });
    return diagnostics;
  }

  const activeNetIds = new Set<number>();
  const compWiredPinCount = new Map<string, number>();

  for (const comp of schematic.components) {
    const def = PARTS_BY_TYPE[comp.type];
    if (!def) continue;
    let wiredCount = 0;
    for (const p of def.pins) {
      const pe = graph.pinByKey.get(`${comp.id}.${p.id}`);
      if (pe?.wired) wiredCount++;
    }
    compWiredPinCount.set(comp.id, wiredCount);
    if (wiredCount > 0) {
      for (const p of def.pins) {
        const nid = getCompNet(graph, comp.id, p.id);
        if (nid >= 0) activeNetIds.add(nid);
      }
    }
  }

  const gndNet = graph.nets.find((n) => n.id === 0);
  const hasAnyWiredNonGround = Array.from(activeNetIds).some((id) => id !== 0);
  if (gndNet && gndNet.pinKeys.length <= graph.groundPinCount && hasAnyWiredNonGround) {
    diagnostics.push({
      severity: 'error',
      code: 'NO_GROUND',
      message: `${circuitLabel} has a Ground component, but it is not connected to the circuit.`,
    });
    return diagnostics;
  }

  const idealSources: { comp: ComponentInstance; nPos: number; nNeg: number }[] = [];
  for (const comp of schematic.components) {
    if (comp.failed) continue;
    if (comp.type === 'battery') {
      const rInt = Number(comp.props.internalResistance ?? 0.1);
      if (rInt <= 1e-9) {
        idealSources.push({
          comp,
          nPos: getCompNet(graph, comp.id, 'pos'),
          nNeg: getCompNet(graph, comp.id, 'neg'),
        });
      }
    } else if (comp.type === 'function_gen' && comp.props.enabled !== false) {
      const rOut = Number(comp.props.outputImpedance ?? 0.1);
      if (rOut <= 1e-9) {
        idealSources.push({
          comp,
          nPos: getCompNet(graph, comp.id, 'pos'),
          nNeg: getCompNet(graph, comp.id, 'neg'),
        });
      }
    }
  }
  if (idealSources.length > 0) {
    const adj = new Map<number, { to: number; comp: ComponentInstance }[]>();
    for (const s of idealSources) {
      if (s.nPos === s.nNeg) {
        diagnostics.push({
          severity: 'error',
          code: 'VOLTAGE_LOOP',
          message: `Ideal voltage source ${s.comp.ref} is shorted directly across itself on net ${describeNet(graph, s.nPos)}.`,
          componentIds: [s.comp.id],
        });
        return diagnostics;
      }
      adj.set(s.nPos, [...(adj.get(s.nPos) ?? []), { to: s.nNeg, comp: s.comp }]);
      adj.set(s.nNeg, [...(adj.get(s.nNeg) ?? []), { to: s.nPos, comp: s.comp }]);
    }
    const visited = new Set<number>();
    const dfs = (u: number, parentEdgeCompId: string | null, stackComps: ComponentInstance[]): ComponentInstance[] | null => {
      visited.add(u);
      for (const edge of adj.get(u) ?? []) {
        if (edge.comp.id === parentEdgeCompId) continue;
        if (visited.has(edge.to)) {
          return [...stackComps, edge.comp];
        }
        const cycle = dfs(edge.to, edge.comp.id, [...stackComps, edge.comp]);
        if (cycle) return cycle;
      }
      return null;
    };
    for (const node of adj.keys()) {
      if (!visited.has(node)) {
        const cycle = dfs(node, null, []);
        if (cycle) {
          diagnostics.push({
            severity: 'error',
            code: 'VOLTAGE_LOOP',
            message: `Loop of ideal voltage sources detected (${cycle.map((c) => c.ref).join(', ')}). Add series resistance or remove a redundant source.`,
            componentIds: cycle.map((c) => c.id),
          });
          return diagnostics;
        }
      }
    }
  }

  const adjConduct = new Map<number, number[]>();
  const addEdge = (a: number, b: number) => {
    if (a < 0 || b < 0) return;
    adjConduct.set(a, [...(adjConduct.get(a) ?? []), b]);
    adjConduct.set(b, [...(adjConduct.get(b) ?? []), a]);
  };

  for (const comp of schematic.components) {
    if ((compWiredPinCount.get(comp.id) ?? 0) === 0) continue;
    for (const [p1, p2] of getConductingEdges(comp, isTransient)) {
      addEdge(getCompNet(graph, comp.id, p1), getCompNet(graph, comp.id, p2));
    }
    // CMOS logic gates have internal 0V ground reference on supply, inputs (1 MΩ pull-down), and output driver
    if (comp.type === 'logic_gate') {
      addEdge(0, getCompNet(graph, comp.id, 'out'));
      addEdge(0, getCompNet(graph, comp.id, 'in_a'));
      if (comp.props.gateType !== 'NOT') {
        addEdge(0, getCompNet(graph, comp.id, 'in_b'));
      }
    }
  }

  const reachableFromGnd = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adjConduct.get(cur) ?? []) {
      if (!reachableFromGnd.has(nxt)) {
        reachableFromGnd.add(nxt);
        queue.push(nxt);
      }
    }
  }

  const floatingNets: number[] = [];
  for (const net of graph.nets) {
    if (net.id === 0) continue;
    const hasWiredPin = net.pinKeys.some((k) => graph.pinByKey.get(k)?.wired);
    if (!hasWiredPin) continue;
    if (!reachableFromGnd.has(net.id)) {
      floatingNets.push(net.id);
    }
  }

  if (floatingNets.length > 0) {
    const firstDesc = describeNet(graph, floatingNets[0]);
    const allNames = floatingNets.map(
      (id) => graph.pinNetNames[graph.nets.find((n) => n.id === id)?.pinKeys[0] ?? ''] ?? `N${id}`
    );
    diagnostics.push({
      severity: 'error',
      code: 'FLOATING_NODE',
      message:
        floatingNets.length === 1
          ? `Node ${firstDesc} has no path to ground, so its voltage is undefined.`
          : `Floating nodes detected (${floatingNets.map((id) => describeNet(graph, id)).join('; ')}): no path to ground, so their voltages are undefined.`,
      netNames: allNames,
    });
    return diagnostics;
  }

  for (const comp of schematic.components) {
    const wiredCount = compWiredPinCount.get(comp.id) ?? 0;
    if (wiredCount === 0) continue;
    const def = PARTS_BY_TYPE[comp.type];
    if (!def) continue;
    for (const p of def.pins) {
      if (!p.required) continue;
      const pe = graph.pinByKey.get(`${comp.id}.${p.id}`);
      if (pe && !pe.wired) {
        diagnostics.push({
          severity: 'warning',
          code: 'UNCONNECTED_PIN',
          message: `${comp.ref} pin "${p.name}" is unconnected.`,
          componentIds: [comp.id],
        });
      }
    }
  }

  return diagnostics;
}

export function solveLinearSystemInPlace(
  M: Float64Array,
  rhs: Float64Array,
  size: number,
  xOut?: Float64Array
): { x: Float64Array; singularRow?: number } {
  const x = xOut && xOut.length === size ? xOut : new Float64Array(size);

  for (let col = 0; col < size; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col * size + col]);
    for (let row = col + 1; row < size; row++) {
      const val = Math.abs(M[row * size + col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }

    if (maxVal < 1e-14) {
      x.fill(0);
      return { x, singularRow: col };
    }

    const colOff = col * size;
    if (pivotRow !== col) {
      const pivOff = pivotRow * size;
      for (let k = col; k < size; k++) {
        const tmp = M[colOff + k];
        M[colOff + k] = M[pivOff + k];
        M[pivOff + k] = tmp;
      }
      const tmpR = rhs[col];
      rhs[col] = rhs[pivotRow];
      rhs[pivotRow] = tmpR;
    }

    const pivot = M[colOff + col];
    const rhsCol = rhs[col];
    for (let row = col + 1; row < size; row++) {
      const rowOff = row * size;
      const factor = M[rowOff + col] / pivot;
      if (factor === 0) continue;
      M[rowOff + col] = 0;
      for (let k = col + 1; k < size; k++) {
        M[rowOff + k] -= factor * M[colOff + k];
      }
      rhs[row] -= factor * rhsCol;
    }
  }

  for (let row = size - 1; row >= 0; row--) {
    const rowOff = row * size;
    let sum = rhs[row];
    for (let col = row + 1; col < size; col++) {
      sum -= M[rowOff + col] * x[col];
    }
    x[row] = sum / M[rowOff + row];
  }
  return { x };
}

export function solveLinearSystem(
  A: Float64Array,
  b: Float64Array,
  size: number
): { x: Float64Array; singularRow?: number } {
  return solveLinearSystemInPlace(new Float64Array(A), new Float64Array(b), size);
}

function isDiodeLike(type: ComponentInstance['type']): boolean {
  return (
    type === 'led' ||
    type === 'signal_diode' ||
    type === 'rectifier_diode' ||
    type === 'zener_diode'
  );
}

function getOffendingNonlinearRefs(activeComps: ComponentInstance[]): string[] {
  return activeComps
    .filter(
      (c) =>
        !c.failed &&
        (isDiodeLike(c.type) ||
          c.type === 'npn_bjt' ||
          c.type === 'pnp_bjt' ||
          c.type === 'n_mosfet' ||
          c.type === 'p_mosfet' ||
          c.type === 'op_amp' ||
          c.type === 'logic_gate')
    )
    .map((c) => c.ref);
}

export function solveDC(
  schematic: CircuitSchematic,
  mcuOverrides?: Record<string, McuDcOverride>
): SolverResult {
  const t0 = performance.now();
  const graph = buildNetGraph(schematic);
  const preDiags = runPreChecks(schematic, graph);
  const hasFatalPreDiag = preDiags.some((d) => d.severity === 'error');

  if (schematic.components.length === 0 || hasFatalPreDiag) {
    return {
      ok: !hasFatalPreDiag,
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
    };
  }

  const activeComps = schematic.components.filter((comp) => {
    const def = PARTS_BY_TYPE[comp.type];
    if (!def) return false;
    return def.pins.some((p) => graph.pinByKey.get(`${comp.id}.${p.id}`)?.wired);
  });

  const benchCcMode = new Map<string, boolean>();
  const relayClosedMap = new Map<string, boolean>();
  const motorSsMap = new Map<string, { omega: number; current: number; backEmf: number; stalled: boolean }>();

  for (const c of activeComps) {
    if (c.type === 'bench_supply') benchCcMode.set(c.id, false);
    if (c.type === 'relay') relayClosedMap.set(c.id, false);
    if (c.type === 'dc_motor') {
      motorSsMap.set(c.id, { omega: 0, current: 0, backEmf: 0, stalled: false });
    }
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

  const runMnaWithModes = (
    gminVal: number,
    sourceScale: number,
    warmStartX?: Float64Array
  ): {
    x: Float64Array;
    vSourceBranchIdx: Map<string, number>;
    totalSize: number;
    iterations: number;
    converged: boolean;
    singularRow?: number;
  } => {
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
        totalSize: 0,
        iterations: 1,
        converged: true,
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
      rhs[brIdx] += vVal * sourceScale;
    };

    const xPrev = new Float64Array(size);
    const hasWarm = Boolean(warmStartX && warmStartX.length === size);
    if (warmStartX && warmStartX.length === size) {
      xPrev.set(warmStartX);
    }

    const diodeOldVd = new Map<string, number>();
    const bjtOldV = new Map<string, { vbe: number; vbc: number }>();
    const mosOldV = new Map<string, { vgs: number; vds: number }>();
    const opampOldDiff = new Map<string, number>();

    for (const c of activeComps) {
      if (c.failed) continue;
      if (isDiodeLike(c.type)) {
        if (hasWarm) {
          const nA = getCompNet(graph, c.id, 'anode');
          const nInt = diodeInternalNode.get(c.id)!;
          diodeOldVd.set(c.id, (nA > 0 ? xPrev[nA - 1] : 0) - xPrev[nInt - 1]);
        } else {
          diodeOldVd.set(c.id, 0);
        }
      } else if (c.type === 'npn_bjt' || c.type === 'pnp_bjt') {
        const pol = c.type === 'npn_bjt' ? 1 : -1;
        if (hasWarm) {
          const nB = getCompNet(graph, c.id, 'base');
          const nC = getCompNet(graph, c.id, 'collector');
          const nE = getCompNet(graph, c.id, 'emitter');
          const vB = nB > 0 ? xPrev[nB - 1] : 0;
          const vC = nC > 0 ? xPrev[nC - 1] : 0;
          const vE = nE > 0 ? xPrev[nE - 1] : 0;
          bjtOldV.set(c.id, { vbe: pol * (vB - vE), vbc: pol * (vB - vC) });
        } else {
          bjtOldV.set(c.id, { vbe: 0, vbc: 0 });
        }
      } else if (c.type === 'n_mosfet' || c.type === 'p_mosfet') {
        const pol = c.type === 'n_mosfet' ? 1 : -1;
        if (hasWarm) {
          const nG = getCompNet(graph, c.id, 'gate');
          const nD = getCompNet(graph, c.id, 'drain');
          const nS = getCompNet(graph, c.id, 'source');
          const vG = nG > 0 ? xPrev[nG - 1] : 0;
          const vD = nD > 0 ? xPrev[nD - 1] : 0;
          const vS = nS > 0 ? xPrev[nS - 1] : 0;
          mosOldV.set(c.id, { vgs: pol * (vG - vS), vds: pol * (vD - vS) });
        } else {
          mosOldV.set(c.id, { vgs: 0, vds: 0 });
        }
      } else if (c.type === 'op_amp') {
        const nP = getCompNet(graph, c.id, 'in_pos');
        const nN = getCompNet(graph, c.id, 'in_neg');
        opampOldDiff.set(c.id, hasWarm ? (nP > 0 ? xPrev[nP - 1] : 0) - (nN > 0 ? xPrev[nN - 1] : 0) : 0);
      }
    }

    const xSol = new Float64Array(size);
    const MAX_ITERS = 120;
    let iter = 0;
    let converged = false;

    for (iter = 1; iter <= MAX_ITERS; iter++) {
      A.fill(0);
      rhs.fill(0);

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
        } else if (comp.type === 'capacitor') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nB = getCompNet(graph, comp.id, 'b');
          stampG(nA, nB, 1 / (comp.failed ? R_SHORT_FAIL : R_OPEN));
        } else if (comp.type === 'inductor') {
          const nA = getCompNet(graph, comp.id, 'a');
          const nB = getCompNet(graph, comp.id, 'b');
          const r = comp.failed ? R_OPEN : Math.max(1e-4, Number(comp.props.dcr ?? 0.1));
          stampG(nA, nB, 1 / r);
        } else if (comp.type === 'function_gen') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          if (comp.props.enabled === false) {
            stampG(nP, nN, 1 / R_OPEN);
          } else {
            const v = evalFunctionGenVoltage(comp, 0);
            const rOut = Math.max(0, Number(comp.props.outputImpedance ?? 0.1));
            stampVSource(nP, nN, vSourceBranchIdx.get(comp.id)!, v, rOut);
          }
        } else if (comp.type === 'bench_supply') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          if (comp.props.enabled === false) {
            stampG(nP, nN, 1 / R_OPEN);
          } else if (benchCcMode.get(comp.id)) {
            const iLim = Math.max(0.001, Number(comp.props.currentLimit ?? 0.5)) * sourceScale;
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
            const vd = iter === 1 && !hasWarm ? model.vfNominal * 0.7 : pnjlim(rawVd, oldVd, nVt, vcrit);
            if ((iter === 1 && !hasWarm) || Math.abs(vd - rawVd) > 1e-6) {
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

            let vd = iter === 1 && !hasWarm ? params.vfInit * 0.5 : pnjlim(rawVd, oldVd, nVt, vcrit);
            if (params.zenerVoltage !== undefined) {
              // Also limit reverse breakdown junction excursion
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
            if ((iter === 1 && !hasWarm) || Math.abs(vd - rawVd) > 1e-6) {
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
              iter === 1 && !hasWarm ? 0.55 : pnjlim(rawVbe, prev.vbe, nVtF, vcritF);
            const vbc =
              iter === 1 && !hasWarm ? -0.5 : pnjlim(rawVbc, prev.vbc, nVtR, vcritR);

            if (
              (iter === 1 && !hasWarm) ||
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

            const vgs = iter === 1 && !hasWarm ? rawVgs : fetlim(rawVgs, prev.vgs, vth);
            const vdsStep = rawVds - prev.vds;
            const vds =
              iter === 1 && !hasWarm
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
              stampI(nVcc, nVee, 1e-3 * sourceScale);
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
            const vT = ev.vTarget * sourceScale;
            const dVa = ev.dvTarget_dVa * sourceScale;
            const dVb = ev.dvTarget_dVb * sourceScale;

            addA(nOut, nOut, gOut);
            addA(nOut, nA, -dVa * gOut);
            if (gateType !== 'NOT' && nB > 0) addA(nOut, nB, -dVb * gOut);
            addRhs(nOut, gOut * (vT - dVa * vA - dVb * vB));
          }
        } else if (comp.type === 'dc_motor') {
          const nP = getCompNet(graph, comp.id, 'pos');
          const nN = getCompNet(graph, comp.id, 'neg');
          if (comp.failed) {
            stampG(nP, nN, 1 / R_OPEN);
          } else {
            const params = getMotorParams(comp);
            const ss = motorSsMap.get(comp.id);
            const eb = (ss?.backEmf ?? 0) * sourceScale;
            stampG(nP, nN, 1 / params.ra);
            stampI(nN, nP, eb / params.ra);
          }
        } else if (comp.type === 'relay') {
          const nCA = getCompNet(graph, comp.id, 'coil_a');
          const nCB = getCompNet(graph, comp.id, 'coil_b');
          const nCom = getCompNet(graph, comp.id, 'com');
          const nNo = getCompNet(graph, comp.id, 'no');
          const nNc = getCompNet(graph, comp.id, 'nc');
          const rCoil = comp.failed ? R_OPEN : Math.max(10, Number(comp.props.coilResistance ?? 120));
          stampG(nCA, nCB, 1 / rCoil);
          const isClosed = !comp.failed && (relayClosedMap.get(comp.id) ?? false);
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
            const ov = mcuOverrides?.[comp.id];
            const rQuiescent = ov?.sleeping ? 50000 : 2000;
            stampG(nVcc, nGnd, 1 / rQuiescent);
            stampG(getCompNet(graph, comp.id, 'a0'), nGnd, 1 / 1e7);
            stampG(getCompNet(graph, comp.id, 'a1'), nGnd, 1 / 1e7);
            stampG(getCompNet(graph, comp.id, 'rx'), nGnd, 1 / 1e7);

            const rPin = Math.max(5, Number(comp.props.pinResistance ?? 100));
            const gpioPinIds = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'tx'];
            for (let idx = 0; idx < gpioPinIds.length; idx++) {
              const pid = gpioPinIds[idx];
              const nPin = getCompNet(graph, comp.id, pid);
              if (nPin < 0) continue;
              const target = ov?.pinTargets.find((t) => t.pinId === pid);
              const pinBurnt = ov?.failedPins?.has(pid) ?? false;
              if (pinBurnt || !target || target.mode === 'hiz') {
                if (!pinBurnt && idx < 8 && ov?.gpioPu && ((ov.gpioPu >>> idx) & 1)) {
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
          totalSize: size,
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
            totalSize: size,
            iterations: iter,
            converged: false,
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
      totalSize: size,
      iterations: iter,
      converged,
    };
  };

  const solveWithHomotopy = (): ReturnType<typeof runMnaWithModes> => {
    let sol = runMnaWithModes(GMIN_DEFAULT, 1.0);
    let iters = sol.iterations;

    if (!sol.converged && sol.singularRow === undefined) {
      // 1. Warm-started gmin stepping (1e-2 down to GMIN_DEFAULT)
      let warmX: Float64Array | undefined;
      let g = 1e-2;
      let gminOk = false;
      while (g >= GMIN_DEFAULT) {
        const trySol = runMnaWithModes(g, 1.0, warmX);
        iters += trySol.iterations;
        if (trySol.converged) {
          warmX = trySol.x;
          if (g <= GMIN_DEFAULT * 1.1) {
            sol = { ...trySol, iterations: iters };
            gminOk = true;
            break;
          }
        }
        g *= 0.1;
      }

      // 2. Warm-started source stepping if gmin stepping did not converge
      if (!gminOk) {
        let srcWarm: Float64Array | undefined;
        const scales = [0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1.0];
        let srcOk = true;
        let lastSrcSol = sol;
        for (const s of scales) {
          let trySol = runMnaWithModes(GMIN_DEFAULT, s, srcWarm);
          iters += trySol.iterations;
          if (!trySol.converged) {
            trySol = runMnaWithModes(1e-6, s, srcWarm);
            iters += trySol.iterations;
          }
          if (!trySol.converged) {
            srcOk = false;
            break;
          }
          srcWarm = trySol.x;
          lastSrcSol = trySol;
        }
        if (srcOk) {
          const polish = runMnaWithModes(GMIN_DEFAULT, 1.0, srcWarm);
          iters += polish.iterations;
          sol = { ...(polish.converged ? polish : lastSrcSol), iterations: iters };
        } else {
          sol = { ...sol, iterations: iters };
        }
      }
    } else {
      sol = { ...sol, iterations: iters };
    }
    return sol;
  };

  let finalSol = solveWithHomotopy();
  let totalIters = finalSol.iterations;

  // Outer fixed-point for Bench Supply CV/CC, Relay Pull-in, and DC Motor steady-state back-EMF
  for (let modePass = 0; modePass < 10 && finalSol.converged; modePass++) {
    let switched = false;

    for (const c of activeComps) {
      if (c.failed) continue;

      if (c.type === 'bench_supply' && c.props.enabled !== false) {
        const nP = getCompNet(graph, c.id, 'pos');
        const nN = getCompNet(graph, c.id, 'neg');
        const vP = nP > 0 ? finalSol.x[nP - 1] : 0;
        const vN = nN > 0 ? finalSol.x[nN - 1] : 0;
        const vSet = Number(c.props.voltage ?? 5);
        const iLim = Math.max(0.001, Number(c.props.currentLimit ?? 0.5));
        const isCc = benchCcMode.get(c.id) ?? false;

        if (!isCc) {
          const br = finalSol.vSourceBranchIdx.get(c.id);
          const iOut = br !== undefined ? finalSol.x[br] : 0;
          if (iOut > iLim + 1e-6) {
            benchCcMode.set(c.id, true);
            switched = true;
          }
        } else if (vP - vN > vSet + 1e-4) {
          benchCcMode.set(c.id, false);
          switched = true;
        }
      } else if (c.type === 'relay') {
        const nCA = getCompNet(graph, c.id, 'coil_a');
        const nCB = getCompNet(graph, c.id, 'coil_b');
        const vCoil = Math.abs(
          (nCA > 0 ? finalSol.x[nCA - 1] : 0) - (nCB > 0 ? finalSol.x[nCB - 1] : 0)
        );
        const pullIn = Math.max(0.2, Number(c.props.pullInVoltage ?? 3.5));
        const dropOut = Math.max(0.05, Number(c.props.dropOutVoltage ?? 1.2));
        const wasClosed = relayClosedMap.get(c.id) ?? false;
        const nextClosed = wasClosed ? vCoil > dropOut : vCoil >= pullIn;
        if (nextClosed !== wasClosed) {
          relayClosedMap.set(c.id, nextClosed);
          switched = true;
        }
      } else if (c.type === 'dc_motor') {
        const nP = getCompNet(graph, c.id, 'pos');
        const nN = getCompNet(graph, c.id, 'neg');
        const vApplied = (nP > 0 ? finalSol.x[nP - 1] : 0) - (nN > 0 ? finalSol.x[nN - 1] : 0);
        const prevSs = motorSsMap.get(c.id)!;
        const nextSs = computeSteadyStateMotor(vApplied, getMotorParams(c));
        if (Math.abs(nextSs.backEmf - prevSs.backEmf) > 5e-3 || nextSs.stalled !== prevSs.stalled) {
          motorSsMap.set(c.id, nextSs);
          switched = true;
        }
      }
    }

    if (!switched) break;
    finalSol = solveWithHomotopy();
    totalIters += finalSol.iterations;
  }

  if (finalSol.singularRow !== undefined) {
    const row = finalSol.singularRow;
    let nodeMsg = `equation #${row + 1}`;
    if (row < numBaseNets) {
      nodeMsg = `node ${describeNet(graph, row + 1)}`;
    }
    return {
      ok: false,
      diagnostics: [
        ...preDiags,
        {
          severity: 'error',
          code: 'SINGULAR_MATRIX',
          message: `Circuit matrix is singular at ${nodeMsg}. Check for floating subcircuits or shorted ideal voltage sources.`,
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
    };
  }

  if (!finalSol.converged) {
    const nlRefs = getOffendingNonlinearRefs(activeComps);
    const hint =
      nlRefs.length > 0
        ? ` Active nonlinear parts: ${nlRefs.join(', ')}. Check for extreme feedback gain, missing current-limiting resistors, or rail conflicts.`
        : '';
    return {
      ok: false,
      diagnostics: [
        ...preDiags,
        {
          severity: 'error',
          code: 'CONVERGENCE',
          message: `Nonlinear Newton-Raphson solver did not converge after gmin stepping and source stepping.${hint}`,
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
    };
  }

  const netVoltages = new Map<number, number>();
  netVoltages.set(0, 0);
  for (let n = 1; n <= numBaseNets; n++) {
    netVoltages.set(n, finalSol.x[n - 1]);
  }
  for (const net of graph.nets) {
    net.voltage = netVoltages.get(net.id) ?? 0;
  }

  const pinVoltages: Record<string, number> = {};
  for (const pe of graph.pinEntries) {
    const nid = graph.pinNetIds[pe.key];
    pinVoltages[pe.key] = netVoltages.get(nid) ?? 0;
  }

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
      opState = 'OK';
      detail = '0.000 V reference';
    } else if (comp.type === 'resistor') {
      vAcross = termV.a - termV.b;
      const r = comp.failed ? R_OPEN : Math.max(1e-4, Number(comp.props.resistance ?? 1000));
      iThrough = vAcross / r;
      power = Math.abs(vAcross * iThrough);
      const pMax = Math.max(1e-4, Number(comp.props.powerRating ?? 0.25));
      const vMax = def.ratings.maxVoltage ?? 250;
      powerPct = (power / pMax) * 100;
      voltagePct = (Math.abs(vAcross) / vMax) * 100;
      totalPowerDissipated += power;
      if (!comp.failed && (powerPct > 100 || voltagePct > 100)) {
        opState = 'OVERLOADED';
        detail = powerPct > 100 ? `Power ${power.toFixed(3)} W > ${pMax} W rating` : `Voltage > ${vMax} V rating`;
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
    } else if (comp.type === 'spst_switch' || comp.type === 'push_button') {
      vAcross = termV.a - termV.b;
      const closed = !comp.failed && comp.props.closed === true;
      const r = closed ? R_SWITCH_CLOSED : R_OPEN;
      iThrough = vAcross / r;
      power = Math.abs(vAcross * iThrough);
      const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 2));
      const vMax = def.ratings.maxVoltage ?? 250;
      currentPct = (Math.abs(iThrough) / iMax) * 100;
      voltagePct = (Math.abs(vAcross) / vMax) * 100;
      totalPowerDissipated += power;
      if (!comp.failed) {
        if (currentPct > 100) {
          opState = 'OVERLOADED';
          detail = `Current exceeds ${iMax} A rating`;
        } else if (!closed) {
          opState = 'OPEN';
          detail = 'Switch open';
        } else {
          detail = 'Closed';
        }
      }
    } else if (comp.type === 'fuse') {
      vAcross = termV.a - termV.b;
      const r = comp.failed ? R_OPEN : R_FUSE_INTACT;
      iThrough = vAcross / r;
      power = Math.abs(vAcross * iThrough);
      const iMax = Math.max(1e-3, Number(comp.props.currentRating ?? 0.5));
      currentPct = (Math.abs(iThrough) / iMax) * 100;
      voltagePct = (Math.abs(vAcross) / (def.ratings.maxVoltage ?? 250)) * 100;
      totalPowerDissipated += power;
      if (!comp.failed && currentPct > 100) {
        opState = 'OVERLOADED';
        detail = `Overcurrent: ${((Math.abs(iThrough) / iMax) * 100).toFixed(0)}% of ${iMax} A rating`;
      }
    } else if (comp.type === 'voltmeter') {
      vAcross = termV.pos - termV.neg;
      iThrough = vAcross / R_VOLTMETER;
      power = Math.abs(vAcross * iThrough);
      const vMax = Math.max(1, Number(comp.props.maxVoltage ?? 300));
      voltagePct = (Math.abs(vAcross) / vMax) * 100;
      detail = `Reading ${vAcross.toFixed(3)} V`;
      if (voltagePct > 100) {
        opState = 'OVERLOADED';
        detail = `Over-range (> ${vMax} V)`;
      }
    } else if (comp.type === 'ammeter') {
      vAcross = termV.pos - termV.neg;
      const r = comp.failed ? R_OPEN : R_AMMETER;
      iThrough = vAcross / r;
      power = Math.abs(vAcross * iThrough);
      const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 5));
      currentPct = (Math.abs(iThrough) / iMax) * 100;
      totalPowerDissipated += power;
      detail = comp.failed ? comp.failureReason ?? 'Blown' : `Reading ${iThrough.toFixed(4)} A`;
      if (!comp.failed && currentPct > 100) {
        opState = 'OVERLOADED';
        detail = `Current exceeds ${iMax} A meter rating`;
      }
    } else if (comp.type === 'battery') {
      vAcross = termV.pos - termV.neg;
      if (!comp.failed) {
        const br = finalSol.vSourceBranchIdx.get(comp.id);
        iThrough = br !== undefined ? finalSol.x[br] : 0;
        power = vAcross * iThrough;
        if (iThrough > 0) totalSupplyCurrent += iThrough;
        const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 2));
        currentPct = (Math.abs(iThrough) / iMax) * 100;
        voltagePct = (Math.abs(vAcross) / (def.ratings.maxVoltage ?? 60)) * 100;
        if (currentPct > 100) {
          opState = 'OVERLOADED';
          detail = `Supply current exceeds ${iMax} A rating`;
        } else {
          detail = `Delivering ${(iThrough * 1000).toFixed(2)} mA`;
        }
      }
    } else if (comp.type === 'bench_supply') {
      vAcross = termV.pos - termV.neg;
      if (comp.props.enabled === false) {
        opState = 'OFF';
        detail = 'Output disabled';
      } else {
        ccActive = benchCcMode.get(comp.id) ?? false;
        const iLim = Math.max(0.001, Number(comp.props.currentLimit ?? 0.5));
        if (ccActive) {
          iThrough = iLim;
          opState = 'CC_MODE';
          detail = `Constant-Current limit active (${(iLim * 1000).toFixed(1)} mA)`;
        } else {
          const br = finalSol.vSourceBranchIdx.get(comp.id);
          iThrough = br !== undefined ? finalSol.x[br] : 0;
          detail = `CV mode: ${vAcross.toFixed(3)} V`;
        }
        power = vAcross * iThrough;
        if (iThrough > 0) totalSupplyCurrent += iThrough;
        currentPct = (Math.abs(iThrough) / iLim) * 100;
        voltagePct = (Math.abs(vAcross) / (def.ratings.maxVoltage ?? 60)) * 100;
      }
    } else if (comp.type === 'capacitor') {
      vAcross = termV.a - termV.b;
      const r = comp.failed ? R_SHORT_FAIL : R_OPEN;
      iThrough = vAcross / r;
      power = Math.abs(vAcross * iThrough);
      const vMax = Math.max(0.1, Number(comp.props.maxVoltage ?? 50));
      const isElec = comp.props.kind === 'electrolytic';
      voltagePct = isElec && vAcross < -1.5 ? 120 : (Math.abs(vAcross) / vMax) * 100;
      if (!comp.failed) {
        if (isElec && vAcross < -1.5) {
          opState = 'OVERLOADED';
          detail = `Reverse polarity (${vAcross.toFixed(2)} V) on electrolytic capacitor`;
        } else if (voltagePct > 100) {
          opState = 'OVERLOADED';
          detail = `Voltage ${Math.abs(vAcross).toFixed(2)} V > ${vMax} V rating`;
        } else {
          detail = `DC Vc = ${vAcross.toFixed(3)} V`;
        }
      }
    } else if (comp.type === 'inductor') {
      vAcross = termV.a - termV.b;
      const dcr = comp.failed ? R_OPEN : Math.max(1e-4, Number(comp.props.dcr ?? 0.1));
      iThrough = vAcross / dcr;
      power = Math.abs(vAcross * iThrough);
      const iMax = Math.max(1e-3, Number(comp.props.maxCurrent ?? 1));
      currentPct = (Math.abs(iThrough) / iMax) * 100;
      totalPowerDissipated += power;
      if (!comp.failed && currentPct > 100) {
        opState = 'OVERLOADED';
        detail = `Current ${Math.abs(iThrough).toFixed(3)} A > ${iMax} A saturation`;
      }
    } else if (comp.type === 'function_gen') {
      vAcross = termV.pos - termV.neg;
      if (comp.props.enabled === false) {
        opState = 'OFF';
        detail = 'Output disabled';
      } else {
        const br = finalSol.vSourceBranchIdx.get(comp.id);
        iThrough = br !== undefined ? finalSol.x[br] : 0;
        power = vAcross * iThrough;
        if (iThrough > 0) totalSupplyCurrent += iThrough;
        const iMax = def.ratings.maxCurrent ?? 2;
        currentPct = (Math.abs(iThrough) / iMax) * 100;
        detail = `${String(comp.props.waveform ?? 'sine').toUpperCase()} @ ${Number(comp.props.frequency ?? 1000)} Hz`;
      }
    } else if (comp.type === 'scope_probe') {
      vAcross = termV.in;
      opState = 'OK';
      detail = `CH${comp.props.channel ?? '1'}: ${vAcross.toFixed(3)} V`;
    } else if (comp.type === 'led') {
      vAcross = termV.anode - termV.cathode;
      if (!comp.failed) {
        const nInt = diodeInternalNode.get(comp.id)!;
        const vInt = finalSol.x[nInt - 1];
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

        if (currentPct > 100) {
          opState = 'OVERLOADED';
          detail = `Forward current ${(iThrough * 1000).toFixed(1)} mA > ${(iMax * 1000).toFixed(1)} mA max`;
        } else if (voltagePct > 100) {
          opState = 'OVERLOADED';
          detail = `Reverse voltage ${Math.abs(vAcross).toFixed(2)} V > ${vRevMax} V max`;
        } else if (vAcross > 0.3 && iThrough < 0.001) {
          opState = 'UNDERDRIVEN';
          detail = `UNDERDRIVEN: forward current ${(iThrough * 1e6).toFixed(1)} µA (< 1 mA threshold)`;
        } else if (vAcross <= 0.3) {
          opState = 'OK';
          detail = vAcross < -0.1 ? 'Reverse biased (off)' : 'Off';
        } else {
          opState = 'OK';
          detail = `Lit (${(iThrough * 1000).toFixed(2)} mA, Vf=${vAcross.toFixed(2)} V)`;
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
        const vInt = finalSol.x[nInt - 1];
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
        } else {
          if (vAcross > 0.1 && vAcross < 0.45 && iThrough < 1e-4) {
            opState = 'UNDERDRIVEN';
            detail = `Below forward knee (${vAcross.toFixed(2)} V < ~0.6 V)`;
          } else if (iThrough >= 1e-4) {
            detail = `Conducting (${(iThrough * 1000).toFixed(2)} mA, Vf=${vAcross.toFixed(2)} V)`;
          } else {
            detail = `Reverse blocking (${vAcross.toFixed(2)} V)`;
          }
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
        iThrough = (vTarget - termV.out) / 50; // current sourced out of OUT pin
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
          detail = `Output/supply rating exceeded`;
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
          detail = `${gateType}: input in indeterminate band -> ${logicLevel} (${termV.out.toFixed(2)} V)`;
        } else {
          detail = `${gateType} output ${logicLevel} (${termV.out.toFixed(2)} V)`;
        }
      }
    } else if (comp.type === 'dc_motor') {
      vAcross = termV.pos - termV.neg;
      if (!comp.failed) {
        const ss = motorSsMap.get(comp.id) ?? computeSteadyStateMotor(vAcross, getMotorParams(comp));
        iThrough = ss.current;
        const mTel = finalizeMotorTelemetry(
          comp,
          vAcross,
          iThrough,
          ss.omega,
          0,
          ss.stalled,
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
      const isClosed = !comp.failed && (relayClosedMap.get(comp.id) ?? false);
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
          detail = voltagePct > 100 ? `Coil ${Math.abs(vCoil).toFixed(1)} V > ${vMax} V max` : `Contact I > ${iMax} A max`;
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
      const ov = mcuOverrides?.[comp.id];
      const rQuiescent = ov?.sleeping ? 50000 : 2000;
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

      const ioIds = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'tx'];
      for (let idx = 0; idx < ioIds.length; idx++) {
        const pid = ioIds[idx];
        const vP = termV[pid] ?? 0;
        const target = ov?.pinTargets.find((t) => t.pinId === pid);
        const pinBurnt = ov?.failedPins?.has(pid) ?? false;
        let iOut = 0;
        if (comp.failed || pinBurnt || !target || target.mode === 'hiz') {
          if (!comp.failed && !pinBurnt && idx < 8 && ov?.gpioPu && ((ov.gpioPu >>> idx) & 1)) {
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
        if (!comp.failed && !pinBurnt) {
          const r = Math.abs(iOut) / iPinMax;
          if (r > maxPinRatio) {
            maxPinRatio = r;
            overloadedPin = pid.toUpperCase();
          }
        }
      }
      pCurr.vcc = -iVccSrc;
      pCurr.gnd = iGndSink;
      pinCurrents = pCurr;
      failedPins = ov?.failedPins ? Array.from(ov.failedPins) : [];
      mcuSnap = ov?.snapshot;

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
        } else if (ov?.sleeping) {
          opState = 'OK';
          detail = `SLEEP (${ov.snapshot?.arch.toUpperCase() ?? 'MCU'}, Vcc=${vSupply.toFixed(2)} V)`;
        } else {
          opState = 'OK';
          detail = ov?.snapshot
            ? `PC=0x${ov.snapshot.pc.toString(16).padStart(4, '0').toUpperCase()} · Vcc=${vSupply.toFixed(2)} V`
            : `Ready (Vcc=${vSupply.toFixed(2)} V)`;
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

  return {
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
}
