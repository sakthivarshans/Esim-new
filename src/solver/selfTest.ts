import { COMPARISON_TASK, deriveRv32iPipeline, runRiscVsCiscComparison } from '../cpu/architectureModel';
import { assembleRv32i } from '../cpu/rv32iAssembler';
import { Rv32iCore } from '../cpu/rv32iCore';
import {
  computeGaugeMetrics,
  computeHealthSummary,
  computeLogicSummary,
  computeScopeSummary,
} from '../export/dashboardCapture';
import { buildExportSvgString } from '../export/exportImage';
import { buildDeterministicPdfReport } from '../export/exportPdfReport';
import { collectMcuSourceArtifacts, serializeValidatedProjectJson } from '../export/exportProject';
import { GUIDED_LESSONS, LessonCheckContext, LessonMilestones } from '../lessons/lessonsCatalog';
import { validateProjectJson } from '../state/projectModel';
import { solveDC } from './dcSolver';
import { createBlankCircuit, EXAMPLE_CIRCUITS } from './sampleCircuits';
import { computeFFT, computeMeasurements } from './scopeMath';
import { stepThermalModel } from './thermalModel';
import { createInitialTransientState, pushMcuUartRxInState, stepTransient } from './transientSolver';
import type { CircuitSchematic, ComponentInstance, SimEvent, ThermalPartState, WireInstance } from './types';

export interface SelfTestCaseResult {
  id: string;
  stage?: string;
  name: string;
  passed: boolean;
  measured: string;
  expected: string;
  detail: string;
}

function makeWire(id: string, fromComp: string, fromPin: string, toComp: string, toPin: string, pts: { x: number; y: number }[]): WireInstance {
  return {
    id,
    points: pts,
    from: { componentId: fromComp, pinId: fromPin },
    to: { componentId: toComp, pinId: toPin },
  };
}

export function runAllSelfTests(): SelfTestCaseResult[] {
  const results: SelfTestCaseResult[] = [];

  // 1. 5V source, 1k and 1k divider
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 1000, powerRating: 0.25 } },
      { id: 'r2', type: 'resistor', ref: 'R2', x: 200, y: -30, rotation: 0, props: { resistance: 1000, powerRating: 0.25 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'r2', 'a', [{ x: 140, y: -30 }, { x: 160, y: -30 }]),
      makeWire('w3', 'r2', 'b', 'g1', 'gnd', [{ x: 240, y: -30 }, { x: 240, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const sol = solveDC({ schemaVersion: 1, name: 'Test 1 Divider', components: comps, wires });
    const vMid = sol.pinVoltages['r1.b'] ?? NaN;
    const iCurr = Math.abs(sol.telemetry['r1']?.currentThrough ?? NaN);
    const vErrPct = Math.abs((vMid - 2.5) / 2.5) * 100;
    const iErrPct = Math.abs((iCurr - 0.0025) / 0.0025) * 100;
    const passed = sol.ok && vErrPct <= 0.1 && iErrPct <= 0.1;

    results.push({
      id: 'ST-1',
      name: '5 V Voltage Divider (1 kΩ + 1 kΩ)',
      passed,
      measured: `V_mid = ${vMid.toFixed(4)} V, I = ${(iCurr * 1000).toFixed(4)} mA`,
      expected: 'V_mid = 2.500 V (±0.1%), I = 2.500 mA (±0.1%)',
      detail: passed ? `Deviation: ${vErrPct.toFixed(4)}%` : `Solver ok=${sol.ok}, V_err=${vErrPct.toFixed(3)}%, I_err=${iErrPct.toFixed(3)}%`,
    });
  }

  // 2. 5V source, Red LED, 330 ohm resistor
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 330, powerRating: 0.25 } },
      { id: 'd1', type: 'led', ref: 'D1', x: 200, y: -30, rotation: 0, props: { color: 'red', maxCurrent: 0.03 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'd1', 'anode', [{ x: 140, y: -30 }, { x: 170, y: -30 }]),
      makeWire('w3', 'd1', 'cathode', 'g1', 'gnd', [{ x: 230, y: -30 }, { x: 230, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const sol = solveDC({ schemaVersion: 1, name: 'Test 2 Red LED + 330R', components: comps, wires });
    const tel = sol.telemetry['d1'];
    const iMa = (tel?.currentThrough ?? 0) * 1000;
    const vf = tel?.voltageAcross ?? 0;
    const passed = sol.ok && iMa >= 8.5 && iMa <= 10.0 && vf >= 1.8 && vf <= 2.1;

    results.push({
      id: 'ST-2',
      name: 'Red LED with 330 Ω Resistor at 5 V',
      passed,
      measured: `I_LED = ${iMa.toFixed(2)} mA, Vf = ${vf.toFixed(3)} V`,
      expected: 'I_LED in 8.5–10.0 mA, Vf in 1.8–2.1 V',
      detail: passed ? `State: ${tel?.operatingState}` : `Out of range or solver error`,
    });
  }

  // 3. Transient RC Step: 5V step, 1 kOhm, 1 uF -> Vc(1 ms) = 3.161 V (±1%)
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 1000, powerRating: 0.25 } },
      { id: 'c1', type: 'capacitor', ref: 'C1', x: 200, y: 0, rotation: 90, props: { capacitance: 1e-6, esr: 0, kind: 'ceramic', maxVoltage: 50, initialVoltage: 0 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'c1', 'a', [{ x: 140, y: -30 }, { x: 200, y: -30 }]),
      makeWire('w3', 'c1', 'b', 'g1', 'gnd', [{ x: 200, y: 30 }, { x: 0, y: 30 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const schematic: CircuitSchematic = { schemaVersion: 1, name: 'Test 3 RC Step', components: comps, wires };
    const tState = createInitialTransientState(schematic);
    const targetSec = 0.001; // 1 ms
    let lastOk = true;
    for (let guard = 0; guard < 1000 && tState.simTimeSec < targetSec - 1e-12; guard++) {
      const rem = targetSec - tState.simTimeSec;
      const stepOut = stepTransient(schematic, tState, 'realistic', [], Math.min(10e-6, rem));
      if (!stepOut.solverResult.ok) {
        lastOk = false;
        break;
      }
    }
    const vCap = tState.capVoltages['c1'] ?? NaN;
    const expectedV = 5 * (1 - Math.exp(-1)); // 3.1606028 V
    const errPct = Math.abs((vCap - expectedV) / expectedV) * 100;
    const passed = lastOk && Math.abs(tState.simTimeSec - targetSec) < 1e-7 && errPct <= 1.0;

    results.push({
      id: 'ST-3',
      name: 'RC Step Response (5 V, 1 kΩ, 1 µF at 1 ms)',
      passed,
      measured: `Vc(1.000 ms) = ${vCap.toFixed(4)} V`,
      expected: 'Vc(1 ms) = 3.161 V (±1.0%)',
      detail: passed ? `Deviation: ${errPct.toFixed(4)}%` : `Error ${errPct.toFixed(3)}%, t=${(tState.simTimeSec * 1000).toFixed(4)} ms`,
    });
  }

  // 5. Overload (DC): LED directly across 5V fails within 50 ms and event log names LED & rating
  {
    let comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'd1', type: 'led', ref: 'D1', x: 100, y: -30, rotation: 0, props: { color: 'red', maxCurrent: 0.03 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'd1', 'anode', [{ x: 0, y: -30 }, { x: 70, y: -30 }]),
      makeWire('w2', 'd1', 'cathode', 'g1', 'gnd', [{ x: 130, y: -30 }, { x: 130, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];

    let thermal: Record<string, ThermalPartState> = {};
    const events: SimEvent[] = [];
    let failedAtMs: number | null = null;
    const dtMs = 5;

    for (let t = dtMs; t <= 50; t += dtMs) {
      const sol = solveDC({ schemaVersion: 1, name: 'Test 5 LED Overload', components: comps, wires });
      const step = stepThermalModel(comps, sol, thermal, t, dtMs / 1000, 'realistic');
      thermal = step.updatedStates;
      events.push(...step.newEvents);
      if (step.newlyFailedIds.includes('d1')) {
        failedAtMs = t;
        comps = comps.map((c) => (c.id === 'd1' ? { ...c, failed: true, failureReason: thermal['d1'].failureReason } : c));
        break;
      }
    }

    const failEvent = events.find((e) => e.severity === 'error' && e.componentRef === 'D1');
    const namesLedAndRating = Boolean(failEvent && failEvent.message.includes('D1') && failEvent.message.includes('exceeded'));
    const passed = failedAtMs !== null && failedAtMs <= 50 && namesLedAndRating;

    results.push({
      id: 'ST-5',
      name: 'Overload (DC): Unprotected LED across 5 V',
      passed,
      measured: failedAtMs !== null ? `Failed at t=${failedAtMs} ms (${failEvent?.message ?? ''})` : 'Did not fail within 50 ms',
      expected: 'Fails within 50 ms; event names D1 and exceeded rating',
      detail: passed ? 'Open-circuit failure triggered and logged' : 'Thermal failure timing or event log mismatch',
    });
  }

  // 5T. Overload (Transient): LED across 5V stepped through transient solver fails within 50 ms
  {
    let comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'd1', type: 'led', ref: 'D1', x: 100, y: -30, rotation: 0, props: { color: 'red', maxCurrent: 0.03 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'd1', 'anode', [{ x: 0, y: -30 }, { x: 70, y: -30 }]),
      makeWire('w2', 'd1', 'cathode', 'g1', 'gnd', [{ x: 130, y: -30 }, { x: 130, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];

    let schematic: CircuitSchematic = { schemaVersion: 1, name: 'Test 5T Transient LED Overload', components: comps, wires };
    const tState = createInitialTransientState(schematic);
    const events: SimEvent[] = [];
    let failedAtMs: number | null = null;
    let postFailCurrent = NaN;

    for (let i = 0; i < 200 && tState.simTimeSec < 0.05; i++) {
      const stepOut = stepTransient(schematic, tState, 'realistic', [], 1e-3);
      events.push(...stepOut.newEvents);
      if (stepOut.newlyFailedIds.includes('d1')) {
        failedAtMs = tState.simTimeSec * 1000;
        comps = comps.map((c) => (c.id === 'd1' ? { ...c, failed: true } : c));
        schematic = { ...schematic, components: comps };
        const after = stepTransient(schematic, tState, 'realistic', [], 1e-3);
        postFailCurrent = after.solverResult.telemetry['d1']?.currentThrough ?? NaN;
        break;
      }
    }

    const failEvent = events.find((e) => e.severity === 'error' && e.componentRef === 'D1');
    const passed = failedAtMs !== null && failedAtMs <= 50 && Boolean(failEvent) && Math.abs(postFailCurrent) < 1e-6;

    results.push({
      id: 'ST-5T',
      name: 'Overload (Transient): Unprotected LED across 5 V',
      passed,
      measured: failedAtMs !== null ? `Failed at t=${failedAtMs.toFixed(2)} ms, post-fail I=${(postFailCurrent * 1e6).toFixed(2)} µA` : 'Did not fail within 50 ms',
      expected: 'Fails within 50 ms, logs D1 event, opens circuit (~0 A)',
      detail: failEvent?.message ?? 'Missing failure event',
    });
  }

  // 6. Overload (DC): 10 ohm resistor (0.25 W) across 5V fails and is logged
  {
    let comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 5 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 10, powerRating: 0.25 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'g1', 'gnd', [{ x: 140, y: -30 }, { x: 140, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];

    let thermal: Record<string, ThermalPartState> = {};
    const events: SimEvent[] = [];
    let failedAtMs: number | null = null;
    const dtMs = 10;

    for (let t = dtMs; t <= 500; t += dtMs) {
      const sol = solveDC({ schemaVersion: 1, name: 'Test 6 Resistor Overload', components: comps, wires });
      const step = stepThermalModel(comps, sol, thermal, t, dtMs / 1000, 'realistic');
      thermal = step.updatedStates;
      events.push(...step.newEvents);
      if (step.newlyFailedIds.includes('r1')) {
        failedAtMs = t;
        break;
      }
    }

    const failEvent = events.find((e) => e.severity === 'error' && e.componentRef === 'R1');
    const passed = failedAtMs !== null && Boolean(failEvent);

    results.push({
      id: 'ST-6',
      name: 'Overload (DC): 10 Ω (0.25 W) Resistor across 5 V',
      passed,
      measured: failedAtMs !== null ? `Failed at t=${failedAtMs} ms (${failEvent?.message ?? ''})` : 'Did not fail within 500 ms',
      expected: 'Power 2.45 W > 0.25 W rating; fails and logs event',
      detail: passed ? 'Resistor opened on sustained overload' : 'Expected resistor thermal failure',
    });
  }

  // 6T. Overload (Transient): 10 ohm resistor (0.25 W) across 5V in transient solver
  {
    let comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 5 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 10, powerRating: 0.25 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'g1', 'gnd', [{ x: 140, y: -30 }, { x: 140, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];

    let schematic: CircuitSchematic = { schemaVersion: 1, name: 'Test 6T Transient Resistor Overload', components: comps, wires };
    const tState = createInitialTransientState(schematic);
    const events: SimEvent[] = [];
    let failedAtMs: number | null = null;
    let postFailCurrent = NaN;

    for (let i = 0; i < 400 && tState.simTimeSec < 0.5; i++) {
      const stepOut = stepTransient(schematic, tState, 'realistic', [], 5e-3);
      events.push(...stepOut.newEvents);
      if (stepOut.newlyFailedIds.includes('r1')) {
        failedAtMs = tState.simTimeSec * 1000;
        comps = comps.map((c) => (c.id === 'r1' ? { ...c, failed: true } : c));
        schematic = { ...schematic, components: comps };
        const after = stepTransient(schematic, tState, 'realistic', [], 5e-3);
        postFailCurrent = after.solverResult.telemetry['r1']?.currentThrough ?? NaN;
        break;
      }
    }

    const failEvent = events.find((e) => e.severity === 'error' && e.componentRef === 'R1');
    const passed = failedAtMs !== null && Boolean(failEvent) && Math.abs(postFailCurrent) < 1e-6;

    results.push({
      id: 'ST-6T',
      name: 'Overload (Transient): 10 Ω (0.25 W) Resistor across 5 V',
      passed,
      measured: failedAtMs !== null ? `Failed at t=${failedAtMs.toFixed(1)} ms, post-fail I=${(postFailCurrent * 1e6).toFixed(2)} µA` : 'Did not fail within 500 ms',
      expected: 'Fails open within 500 ms (~2.45 W > 0.25 W) and logs R1 event',
      detail: failEvent?.message ?? 'Missing failure event',
    });
  }

  // C1. Capacitor Overvoltage Short-Circuit Failure (10 V rated cap across 24 V via 100 ohm)
  {
    let comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 24, internalResistance: 0.1, maxCurrent: 5 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 100, powerRating: 10 } },
      { id: 'c1', type: 'capacitor', ref: 'C1', x: 200, y: 0, rotation: 90, props: { capacitance: 1e-6, esr: 0.05, kind: 'ceramic', maxVoltage: 10, initialVoltage: 0 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'c1', 'a', [{ x: 140, y: -30 }, { x: 200, y: -30 }]),
      makeWire('w3', 'c1', 'b', 'g1', 'gnd', [{ x: 200, y: 30 }, { x: 0, y: 30 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];

    let schematic: CircuitSchematic = { schemaVersion: 1, name: 'Test C1 Cap Overvoltage', components: comps, wires };
    const tState = createInitialTransientState(schematic);
    const events: SimEvent[] = [];
    let failedAtMs: number | null = null;
    let postFailCapV = NaN;

    for (let i = 0; i < 600 && tState.simTimeSec < 0.75; i++) {
      const stepOut = stepTransient(schematic, tState, 'realistic', [], 2e-3);
      events.push(...stepOut.newEvents);
      if (stepOut.newlyFailedIds.includes('c1')) {
        failedAtMs = tState.simTimeSec * 1000;
        comps = comps.map((c) => (c.id === 'c1' ? { ...c, failed: true } : c));
        schematic = { ...schematic, components: comps };
        const after = stepTransient(schematic, tState, 'realistic', [], 1e-3);
        postFailCapV = after.solverResult.telemetry['c1']?.voltageAcross ?? NaN;
        break;
      }
    }

    const failEvent = events.find((e) => e.severity === 'error' && e.componentRef === 'C1');
    // After short failure (1 ohm vs 100 ohm + 0.1 ohm): V_cap ≈ 24 * (1 / 101.1) ≈ 0.237 V
    const passed =
      failedAtMs !== null &&
      Boolean(failEvent) &&
      postFailCapV > 0.15 &&
      postFailCapV < 0.35;

    results.push({
      id: 'ST-C1',
      name: 'Overvoltage (Transient): 10 V Capacitor across 24 V',
      passed,
      measured: failedAtMs !== null ? `Shorted at t=${failedAtMs.toFixed(1)} ms, V_fail=${postFailCapV.toFixed(3)} V` : 'Did not fail within 750 ms',
      expected: 'Fails shorted (~1 Ω, V_fail ≈ 0.24 V) and logs C1 event',
      detail: failEvent?.message ?? 'Missing capacitor failure event',
    });
  }

  // 7. Underdrive: LED with 100 k from 5 V shows UNDERDRIVEN (~30 uA)
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 100000, powerRating: 0.25 } },
      { id: 'd1', type: 'led', ref: 'D1', x: 200, y: -30, rotation: 0, props: { color: 'red', maxCurrent: 0.03 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'd1', 'anode', [{ x: 140, y: -30 }, { x: 170, y: -30 }]),
      makeWire('w3', 'd1', 'cathode', 'g1', 'gnd', [{ x: 230, y: -30 }, { x: 230, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const sol = solveDC({ schemaVersion: 1, name: 'Test 7 LED Underdrive', components: comps, wires });
    const tel = sol.telemetry['d1'];
    const iUa = (tel?.currentThrough ?? 0) * 1e6;
    const passed = sol.ok && tel?.operatingState === 'UNDERDRIVEN' && iUa >= 20 && iUa <= 45;

    results.push({
      id: 'ST-7',
      name: 'Underdrive: Red LED with 100 kΩ at 5 V',
      passed,
      measured: `State = ${tel?.operatingState ?? 'N/A'}, I_LED = ${iUa.toFixed(2)} µA`,
      expected: 'State = UNDERDRIVEN, current ~30 µA (20–45 µA)',
      detail: tel?.statusDetail ?? '',
    });
  }

  // 8. No ground: solver refuses to run and names the circuit
  {
    const circuitName = 'Ungrounded Divider Lab';
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 1000, powerRating: 0.25 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'v1', 'neg', [{ x: 140, y: -30 }, { x: 140, y: 30 }, { x: 0, y: 30 }]),
    ];
    const sol = solveDC({ schemaVersion: 1, name: circuitName, components: comps, wires });
    const err = sol.diagnostics.find((d) => d.code === 'NO_GROUND');
    const passed = !sol.ok && Boolean(err && err.message.includes(circuitName));

    results.push({
      id: 'ST-8',
      name: 'Pre-run Check: Missing Ground Reference',
      passed,
      measured: err ? err.message : 'Solver did not reject circuit',
      expected: `Refuses to run and names "${circuitName}"`,
      detail: passed ? 'Rejected cleanly before MNA assembly' : 'Missing or incomplete diagnostic',
    });
  }

  // 9. Floating node: message names the nodes involved
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 1000, powerRating: 0.25 } },
      // Floating island: R2 and D1 wired together with no path to GND
      { id: 'r2', type: 'resistor', ref: 'R2', x: 300, y: -30, rotation: 0, props: { resistance: 1000, powerRating: 0.25 } },
      { id: 'd1', type: 'led', ref: 'D1', x: 400, y: -30, rotation: 0, props: { color: 'red', maxCurrent: 0.03 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'g1', 'gnd', [{ x: 140, y: -30 }, { x: 140, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
      makeWire('w4', 'r2', 'b', 'd1', 'anode', [{ x: 340, y: -30 }, { x: 370, y: -30 }]),
    ];
    const sol = solveDC({ schemaVersion: 1, name: 'Floating Island Test', components: comps, wires });
    const err = sol.diagnostics.find((d) => d.code === 'FLOATING_NODE');
    const namesNodes = Boolean(err && err.message.includes('R2') && err.message.includes('D1') && (err.netNames?.length ?? 0) > 0);
    const passed = !sol.ok && namesNodes;

    results.push({
      id: 'ST-9',
      name: 'Pre-run Check: Floating Node Detection',
      passed,
      measured: err ? err.message : 'Solver did not flag floating node',
      expected: 'Refuses to run and names floating node(s) between R2 and D1',
      detail: passed ? `Flagged nets: ${err?.netNames?.join(', ')}` : 'Missing floating node diagnostic',
    });
  }

  // 4. NPN BJT Common-Emitter Active Stage (5 V supply, Rb=100k, Rc=470, beta=100)
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'rb', type: 'resistor', ref: 'Rb', x: 100, y: 0, rotation: 0, props: { resistance: 100000, powerRating: 0.25 } },
      { id: 'rc', type: 'resistor', ref: 'Rc', x: 150, y: -60, rotation: 0, props: { resistance: 470, powerRating: 0.25 } },
      { id: 'q1', type: 'npn_bjt', ref: 'Q1', x: 200, y: 0, rotation: 0, props: { beta: 100, maxCurrent: 0.5, maxVoltage: 40, maxPower: 0.625 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'rb', 'a', [{ x: 0, y: -30 }, { x: 60, y: 0 }]),
      makeWire('w2', 'v1', 'pos', 'rc', 'a', [{ x: 0, y: -30 }, { x: 110, y: -60 }]),
      makeWire('w3', 'rb', 'b', 'q1', 'base', [{ x: 140, y: 0 }, { x: 170, y: 0 }]),
      makeWire('w4', 'rc', 'b', 'q1', 'collector', [{ x: 190, y: -60 }, { x: 220, y: -30 }]),
      makeWire('w5', 'q1', 'emitter', 'g1', 'gnd', [{ x: 220, y: 30 }, { x: 0, y: 40 }]),
      makeWire('w6', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const sol = solveDC({ schemaVersion: 1, name: 'Test 4 NPN BJT Stage', components: comps, wires });
    const tel = sol.telemetry['q1'];
    const vbe = sol.pinVoltages['q1.base'] ?? NaN;
    const vce = sol.pinVoltages['q1.collector'] ?? NaN;
    const icMa = (tel?.currentThrough ?? 0) * 1000;
    const passed =
      sol.ok &&
      tel?.region === 'ACTIVE' &&
      vbe >= 0.55 &&
      vbe <= 0.78 &&
      icMa >= 3.5 &&
      icMa <= 5.5 &&
      vce >= 2.0 &&
      vce <= 3.5;

    results.push({
      id: 'ST-4',
      name: 'NPN BJT Active Stage (Rb=100 kΩ, Rc=470 Ω, β=100)',
      passed,
      measured: `Region=${tel?.region ?? 'N/A'}, Vbe=${vbe.toFixed(3)} V, Ic=${icMa.toFixed(2)} mA, Vce=${vce.toFixed(3)} V`,
      expected: 'Region = ACTIVE, Vbe ≈ 0.65 V, Ic ≈ 4.4 mA, Vce ≈ 2.9 V',
      detail: tel?.statusDetail ?? 'BJT solver error',
    });
  }

  // D1. Diode Half-Wave Rectifier Peak (5 Vpk 500 Hz sine -> 1N4007 -> 10 k || 10 uF)
  {
    const comps: ComponentInstance[] = [
      { id: 'fg1', type: 'function_gen', ref: 'FG1', x: 0, y: 0, rotation: 0, props: { waveform: 'sine', frequency: 500, amplitude: 5, offset: 0, dutyCycle: 50, outputImpedance: 0.1, enabled: true } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 40, y: 60, rotation: 0, props: {} },
      { id: 'd1', type: 'rectifier_diode', ref: 'D1', x: 100, y: -10, rotation: 0, props: { maxCurrent: 1, maxReverseVoltage: 400 } },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 180, y: 0, rotation: 90, props: { resistance: 10000, powerRating: 0.25 } },
      { id: 'c1', type: 'capacitor', ref: 'C1', x: 240, y: 0, rotation: 90, props: { capacitance: 10e-6, esr: 0.05, kind: 'ceramic', maxVoltage: 50, initialVoltage: 0 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'fg1', 'pos', 'd1', 'anode', [{ x: 40, y: -10 }, { x: 70, y: -10 }]),
      makeWire('w2', 'd1', 'cathode', 'r1', 'a', [{ x: 130, y: -10 }, { x: 180, y: -40 }]),
      makeWire('w3', 'r1', 'a', 'c1', 'a', [{ x: 180, y: -40 }, { x: 240, y: -30 }]),
      makeWire('w4', 'c1', 'b', 'g1', 'gnd', [{ x: 240, y: 30 }, { x: 180, y: 40 }, { x: 40, y: 40 }]),
      makeWire('w5', 'fg1', 'neg', 'g1', 'gnd', [{ x: 40, y: 10 }, { x: 40, y: 40 }]),
    ];
    const sch: CircuitSchematic = { schemaVersion: 1, name: 'Test D1 Rectifier Peak', components: comps, wires };
    const tState = createInitialTransientState(sch);
    let peakVout = -Infinity;
    let minVout = Infinity;
    let ok = true;

    for (let i = 0; i < 600 && tState.simTimeSec < 0.004; i++) {
      const out = stepTransient(sch, tState, 'realistic', [], 25e-6);
      if (!out.solverResult.ok) {
        ok = false;
        break;
      }
      const v = out.solverResult.pinVoltages['d1.cathode'] ?? NaN;
      if (Number.isFinite(v)) {
        peakVout = Math.max(peakVout, v);
        minVout = Math.min(minVout, v);
      }
    }

    const passed = ok && peakVout >= 4.05 && peakVout <= 4.55 && minVout >= -0.05;
    results.push({
      id: 'ST-D1',
      name: 'Diode Half-Wave Rectifier Peak (5 Vpk Sine)',
      passed,
      measured: `Peak Vout = ${peakVout.toFixed(3)} V, Min = ${minVout.toFixed(3)} V`,
      expected: 'Peak Vout in 4.05–4.55 V (5 Vpk − Vf), negative blocked (≥ -0.05 V)',
      detail: passed ? 'Forward Vf drop and reverse blocking verified' : 'Rectifier peak out of expected bounds',
    });
  }

  // M1. N-MOSFET Switch Driving DC Motor (Vgs=0 -> CUTOFF, Vgs=5V -> ACTIVE spinning motor)
  {
    const makeMotorMosSch = (vGate: number): CircuitSchematic => ({
      schemaVersion: 1,
      name: 'Test M1 MOSFET Motor',
      components: [
        { id: 'vdd', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 6, internalResistance: 0.05, maxCurrent: 5 } },
        { id: 'vg', type: 'battery', ref: 'V2', x: -100, y: 0, rotation: 0, props: { voltage: vGate, internalResistance: 0.1, maxCurrent: 1 } },
        { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
        { id: 'mot1', type: 'dc_motor', ref: 'MOT1', x: 100, y: -30, rotation: 0, props: { nominalVoltage: 6, armatureResistance: 4, armatureInductance: 2e-3, ke: 0.015, loadTorque: 0, maxCurrent: 2 } },
        { id: 'm1', type: 'n_mosfet', ref: 'M1', x: 180, y: 20, rotation: 0, props: { vth: 2.0, kp: 2.0, maxCurrent: 5, maxVoltage: 60, maxPower: 5 } },
      ],
      wires: [
        makeWire('w1', 'vdd', 'pos', 'mot1', 'pos', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
        makeWire('w2', 'mot1', 'neg', 'm1', 'drain', [{ x: 140, y: -30 }, { x: 200, y: -10 }]),
        makeWire('w3', 'vg', 'pos', 'm1', 'gate', [{ x: -100, y: -30 }, { x: 150, y: 20 }]),
        makeWire('w4', 'm1', 'source', 'g1', 'gnd', [{ x: 200, y: 50 }, { x: 0, y: 60 }]),
        makeWire('w5', 'vdd', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 60 }]),
        makeWire('w6', 'vg', 'neg', 'g1', 'gnd', [{ x: -100, y: 30 }, { x: 0, y: 60 }]),
      ],
    });

    const offSol = solveDC(makeMotorMosSch(0));
    const offRegion = offSol.telemetry['m1']?.region;
    const offRpm = offSol.telemetry['mot1']?.motorRpm ?? NaN;

    const onSch = makeMotorMosSch(5);
    const tState = createInitialTransientState(onSch);
    let lastOnRes = offSol;
    for (let i = 0; i < 200 && tState.simTimeSec < 0.12; i++) {
      const out = stepTransient(onSch, tState, 'warn_only', [], 1e-3);
      lastOnRes = out.solverResult;
      if (!lastOnRes.ok) break;
    }
    const onRegion = lastOnRes.telemetry['m1']?.region;
    const onRpm = lastOnRes.telemetry['mot1']?.motorRpm ?? 0;

    const passed =
      offSol.ok &&
      offRegion === 'CUTOFF' &&
      Math.abs(offRpm) < 1 &&
      lastOnRes.ok &&
      onRegion === 'ACTIVE' &&
      onRpm > 500;

    results.push({
      id: 'ST-M1',
      name: 'MOSFET Switch Driving DC Motor (Off vs On)',
      passed,
      measured: `0V: ${offRegion ?? 'N/A'} (${Math.round(offRpm)} RPM) · 5V: ${onRegion ?? 'N/A'} (${Math.round(onRpm)} RPM at 120 ms)`,
      expected: '0V gate -> CUTOFF (0 RPM), 5V gate -> ACTIVE (> 500 RPM)',
      detail: passed ? 'Low-side MOSFET gate switching & motor spin-up verified' : 'Unexpected MOSFET region or motor RPM',
    });
  }

  // R1. SPDT Relay Pull-in & Drop-out Hysteresis
  {
    const makeRelaySch = (vCoil: number): CircuitSchematic => ({
      schemaVersion: 1,
      name: 'Test R1 Relay Hysteresis',
      components: [
        { id: 'vc', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: vCoil, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'vs', type: 'battery', ref: 'V2', x: 200, y: 0, rotation: 0, props: { voltage: 6, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
        { id: 'k1', type: 'relay', ref: 'K1', x: 100, y: 0, rotation: 0, props: { coilResistance: 120, pullInVoltage: 3.5, dropOutVoltage: 1.2, maxVoltage: 12, maxCurrent: 5 } },
        { id: 'rl', type: 'resistor', ref: 'RL', x: 200, y: 100, rotation: 0, props: { resistance: 100, powerRating: 1 } },
      ],
      wires: [
        makeWire('w1', 'vc', 'pos', 'k1', 'coil_a', [{ x: 0, y: -30 }, { x: 60, y: -20 }]),
        makeWire('w2', 'k1', 'coil_b', 'g1', 'gnd', [{ x: 60, y: 20 }, { x: 0, y: 60 }]),
        makeWire('w3', 'vc', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 60 }]),
        makeWire('w4', 'vs', 'pos', 'k1', 'com', [{ x: 200, y: -30 }, { x: 140, y: 0 }]),
        makeWire('w5', 'k1', 'no', 'rl', 'a', [{ x: 140, y: -20 }, { x: 160, y: 100 }]),
        makeWire('w6', 'rl', 'b', 'g1', 'gnd', [{ x: 240, y: 100 }, { x: 0, y: 60 }]),
        makeWire('w7', 'vs', 'neg', 'g1', 'gnd', [{ x: 200, y: 30 }, { x: 0, y: 60 }]),
      ],
    });

    const sch25 = makeRelaySch(2.5);
    const tState = createInitialTransientState(sch25);

    stepTransient(sch25, tState, 'warn_only', [], 1e-4);
    const s1 = stepTransient(sch25, tState, 'warn_only', [], 1e-4); // 2.5V (< 3.5 pull-in -> still open)

    const sch45 = makeRelaySch(4.5);
    stepTransient(sch45, tState, 'warn_only', [], 1e-4);
    const s2 = stepTransient(sch45, tState, 'warn_only', [], 1e-4); // 4.5V (> 3.5 pull-in -> closes)

    const sch20 = makeRelaySch(2.0);
    stepTransient(sch20, tState, 'warn_only', [], 1e-4);
    const s3 = stepTransient(sch20, tState, 'warn_only', [], 1e-4); // 2.0V (> 1.2 drop-out -> latched closed!)

    const sch08 = makeRelaySch(0.8);
    stepTransient(sch08, tState, 'warn_only', [], 1e-4);
    const s4 = stepTransient(sch08, tState, 'warn_only', [], 1e-4); // 0.8V (< 1.2 drop-out -> opens!)

    const c1 = s1.solverResult.telemetry['k1']?.relayClosed;
    const c2 = s2.solverResult.telemetry['k1']?.relayClosed;
    const c3 = s3.solverResult.telemetry['k1']?.relayClosed;
    const c4 = s4.solverResult.telemetry['k1']?.relayClosed;
    const vLoadClosed = s2.solverResult.pinVoltages['rl.a'] ?? 0;
    const vLoadOpen = s4.solverResult.pinVoltages['rl.a'] ?? 0;

    const passed = c1 === false && c2 === true && c3 === true && c4 === false && vLoadClosed > 5.8 && vLoadOpen < 0.05;
    results.push({
      id: 'ST-R1',
      name: 'Relay Pull-In (3.5 V) & Drop-Out (1.2 V) Hysteresis',
      passed,
      measured: `2.5V:${c1 ? 'CLOSED' : 'OPEN'} -> 4.5V:${c2 ? 'CLOSED' : 'OPEN'} -> 2.0V:${c3 ? 'CLOSED' : 'OPEN'} -> 0.8V:${c4 ? 'CLOSED' : 'OPEN'}`,
      expected: '2.5V:OPEN -> 4.5V:CLOSED -> 2.0V:CLOSED (latched) -> 0.8V:OPEN',
      detail: `V_load(closed)=${vLoadClosed.toFixed(2)} V, V_load(open)=${vLoadOpen.toFixed(4)} V`,
    });
  }

  // 10A. RV32I RISC MCU: LED Drive + Sleep (WFI) Timer Wake + Brown-Out Reset
  {
    const rvProg = `
      li s0, GPIO_DIR
      li t0, 1
      sw t0, 0(s0)
      li s1, GPIO_OUT
      sw t0, 0(s1)
      li s2, UART_TX
      li t1, 65
      sw t1, 0(s2)
      li s3, TMR_CMP
      li t1, 30
      sw t1, 0(s3)
      li s4, IRQ_EN
      sw t0, 0(s4)
      li s5, TMR_CTRL
      li t1, 3
      sw t1, 0(s5)
      wfi
      li t1, 87
      sw t1, 0(s2)
    hang:
      j hang
    `;
    const makeRvSch = (vSupply: number): CircuitSchematic => ({
      schemaVersion: 1,
      name: 'Test 10A RV32I Co-Sim',
      components: [
        { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: vSupply, internalResistance: 0.05, maxCurrent: 2 } },
        { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
        {
          id: 'u1',
          type: 'rv32i_mcu',
          ref: 'U1',
          x: 200,
          y: 0,
          rotation: 0,
          props: { clockHz: '10000', vBrownOut: 2.7, maxVoltage: 6.0, maxPinCurrent: 0.025, pinResistance: 100, program: rvProg },
        },
        { id: 'r1', type: 'resistor', ref: 'R1', x: 340, y: -70, rotation: 0, props: { resistance: 330, powerRating: 0.25 } },
        { id: 'd1', type: 'led', ref: 'D1', x: 440, y: -70, rotation: 0, props: { color: 'red', maxCurrent: 0.03 } },
      ],
      wires: [
        makeWire('w1', 'v1', 'pos', 'u1', 'vcc', [{ x: 0, y: -30 }, { x: 140, y: -50 }]),
        makeWire('w2', 'u1', 'gnd', 'g1', 'gnd', [{ x: 140, y: -30 }, { x: 0, y: 40 }]),
        makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
        makeWire('w4', 'u1', 'p0', 'r1', 'a', [{ x: 260, y: -70 }, { x: 300, y: -70 }]),
        makeWire('w5', 'r1', 'b', 'd1', 'anode', [{ x: 380, y: -70 }, { x: 410, y: -70 }]),
        makeWire('w6', 'd1', 'cathode', 'g1', 'gnd', [{ x: 470, y: -70 }, { x: 470, y: 40 }, { x: 0, y: 40 }]),
      ],
    });

    const sch5v = makeRvSch(5);
    const tState = createInitialTransientState(sch5v);
    let sawSleep = false;
    let maxSleepDtMs = 0;
    let lastActiveOut = stepTransient(sch5v, tState, 'realistic', [], 1e-3);
    for (let i = 0; i < 140 && tState.simTimeSec < 0.02; i++) {
      lastActiveOut = stepTransient(sch5v, tState, 'realistic', [], 5e-3);
      if (lastActiveOut.solverResult.telemetry['u1']?.mcu?.sleeping) {
        sawSleep = true;
      }
      if (sawSleep) {
        maxSleepDtMs = Math.max(maxSleepDtMs, lastActiveOut.dtUsed * 1000);
      }
    }

    const iLedMa = (lastActiveOut.solverResult.telemetry['d1']?.currentThrough ?? 0) * 1000;
    const uartTx = lastActiveOut.solverResult.telemetry['u1']?.mcu?.uartTxText ?? '';
    const vP0 = lastActiveOut.solverResult.pinVoltages['u1.p0'] ?? 0;

    // Now drop supply below 2.7 V BOR threshold
    const schBor = makeRvSch(2.0);
    stepTransient(schBor, tState, 'realistic', [], 1e-3);
    const borOut = stepTransient(schBor, tState, 'realistic', [], 1e-3);
    const borSnap = borOut.solverResult.telemetry['u1']?.mcu;
    const iLedBorUa = (borOut.solverResult.telemetry['d1']?.currentThrough ?? 1) * 1e6;

    const passed =
      lastActiveOut.solverResult.ok &&
      sawSleep &&
      uartTx === 'AW' &&
      iLedMa >= 5.5 &&
      iLedMa <= 8.5 &&
      vP0 >= 4.0 &&
      Boolean(borSnap?.brownOut) &&
      borSnap?.pc === 0 &&
      Math.abs(iLedBorUa) < 10;

    results.push({
      id: 'ST-10A',
      name: 'RV32I MCU: GPIO + LED, UART, WFI Sleep Wake & Brown-Out',
      passed,
      measured: `5V: I_LED=${iLedMa.toFixed(2)} mA, UART="${uartTx}", SleepDt=${maxSleepDtMs.toFixed(2)} ms · 2V: BOR=${borSnap?.brownOut ? 'YES' : 'NO'}, PC=${borSnap?.pc ?? -1}`,
      expected: '5V: I_LED ≈ 6.9 mA, UART="AW" (sleep->Timer wake), 2V: BOR=YES, PC=0, LED off',
      detail: passed ? 'RV32I co-simulation, WFI fast-forward, and BOR verified' : `Unexpected MCU state (UART="${uartTx}", Vp0=${vP0.toFixed(2)}V)`,
    });
  }

  // 10B. 8051 CISC MCU: Potentiometer ADC -> PWM0, UART, & Per-Pin Short Burnout
  {
    const prog8051 = `
      ORG 0000H
      MOV P1DIR, #01H
      SETB P1.0
      MOV PWMCON, #01H
      MOV ADCCON, #00H
      MOV A, #'#'
      MOV SBUF, A
    LOOP:
      MOV A, ADCH
      MOV PWM0, A
      SJMP LOOP
      END
    `;
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.05, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'rv1', type: 'potentiometer', ref: 'RV1', x: 80, y: 0, rotation: 90, props: { resistance: 10000, wiper: 50, powerRating: 0.25 } },
      {
        id: 'u1',
        type: 'mcs51_mcu',
        ref: 'U1',
        x: 220,
        y: 0,
        rotation: 0,
        props: { clockHz: '1000', vBrownOut: 2.7, maxVoltage: 6.0, maxPinCurrent: 0.025, pinResistance: 100, program: prog8051 },
      },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 360, y: -30, rotation: 0, props: { resistance: 330, powerRating: 0.25 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'rv1', 'a', [{ x: 0, y: -30 }, { x: 80, y: -40 }]),
      makeWire('w2', 'rv1', 'a', 'u1', 'vcc', [{ x: 80, y: -40 }, { x: 160, y: -50 }]),
      makeWire('w3', 'rv1', 'b', 'g1', 'gnd', [{ x: 80, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w4', 'u1', 'gnd', 'g1', 'gnd', [{ x: 160, y: -30 }, { x: 0, y: 40 }]),
      makeWire('w5', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
      makeWire('w6', 'rv1', 'wiper', 'u1', 'a0', [{ x: 110, y: 0 }, { x: 160, y: -10 }]),
      makeWire('w7', 'u1', 'p2', 'r1', 'a', [{ x: 280, y: -30 }, { x: 320, y: -30 }]),
      makeWire('w8', 'r1', 'b', 'g1', 'gnd', [{ x: 400, y: -30 }, { x: 400, y: 40 }, { x: 0, y: 40 }]),
      // Short P1.0 directly to GND to test per-pin 25 mA overcurrent burnout (~50 mA)
      makeWire('w9', 'u1', 'p0', 'g1', 'gnd', [{ x: 280, y: -70 }, { x: 280, y: 40 }, { x: 0, y: 40 }]),
    ];

    const sch: CircuitSchematic = { schemaVersion: 1, name: 'Test 10B 8051 ADC PWM & Pin Burn', components: comps, wires };
    const tState = createInitialTransientState(sch);
    const allEvts: SimEvent[] = [];
    let lastOut = stepTransient(sch, tState, 'realistic', [], 1e-3);
    for (let i = 0; i < 1200 && tState.simTimeSec < 1.25; i++) {
      lastOut = stepTransient(sch, tState, 'realistic', [], 5e-3);
      allEvts.push(...lastOut.newEvents);
      if (lastOut.solverResult.telemetry['u1']?.failedPins?.includes('p0')) {
        // Step one more frame to observe open-circuit current after pin burnout
        lastOut = stepTransient(sch, tState, 'realistic', [], 1e-3);
        break;
      }
    }

    const tel = lastOut.solverResult.telemetry['u1'];
    const snap = tel?.mcu;
    const duty0 = snap?.pwmDuty[0] ?? -1;
    const uart = snap?.uartTxText ?? '';
    const p0Burned = Boolean(tel?.failedPins?.includes('p0'));
    const postBurnP0Ua = Math.abs((tel?.pinCurrents?.p0 ?? 1) * 1e6);
    const burnEvent = allEvts.find((e) => e.severity === 'error' && e.message.includes('P0'));

    const passed =
      lastOut.solverResult.ok &&
      !comps[3].failed &&
      duty0 >= 120 &&
      duty0 <= 136 &&
      uart.startsWith('#') &&
      p0Burned &&
      postBurnP0Ua < 5 &&
      Boolean(burnEvent);

    results.push({
      id: 'ST-10B',
      name: '8051 MCU: ADC -> PWM0, UART TX & Per-Pin Burnout',
      passed,
      measured: `PWM0=${duty0}/255 (~${((duty0 / 255) * 100).toFixed(0)}%), UART="${uart}", P0=${p0Burned ? 'BURNED' : 'OK'} (${postBurnP0Ua.toFixed(2)} µA)`,
      expected: 'PWM0 ≈ 128 (~50% from RV1), UART="#", P0 burned open (< 5 µA) while MCU lives',
      detail: burnEvent?.message ?? 'Missing P0 per-pin failure event',
    });
  }

  // 11. Stage 5: Architecture Comparison (RV32I vs 8051) & Trace-Derived Pipeline Verification
  {
    const cmp = runRiscVsCiscComparison(
      COMPARISON_TASK.rv32iSource,
      COMPARISON_TASK.mcs51Source,
      1_000_000,
      '12t'
    );

    // Also verify load-use hazard stall (+1 cycle) + JAL (+1 flush) on synthetic snippet
    const hazardAsm = assembleRv32i(`
      lui s0, 0x40000
      lw t0, 8(s0)
      andi t0, t0, 1
      j done
    done:
      ebreak
    `);
    const hazardCore = new Rv32iCore();
    hazardCore.loadProgram(hazardAsm);
    for (let i = 0; i < 10 && !hazardCore.halted; i++) hazardCore.stepInstruction();
    const hazardPipe = deriveRv32iPipeline(hazardCore.getTraceEntries());

    const passed =
      cmp.rv32i.ok &&
      cmp.mcs51.ok &&
      cmp.rv32i.verifiedTiming &&
      cmp.mcs51.verifiedTiming &&
      cmp.rv32i.sumResult === 55 &&
      cmp.rv32i.ramValue === 55 &&
      cmp.rv32i.gpioToggles === 6 &&
      cmp.rv32i.codeSizeBytes === 72 &&
      cmp.rv32i.instructionCount === 65 &&
      cmp.rvPipeline.loadUseStalls === 0 &&
      cmp.rvPipeline.branchPenaltyCycles === 28 &&
      cmp.rv32i.totalClockCycles === 97 &&
      cmp.mcs51.sumResult === 55 &&
      cmp.mcs51.ramValue === 55 &&
      cmp.mcs51.gpioToggles === 6 &&
      cmp.mcs51.codeSizeBytes === 23 &&
      cmp.mcs51.instructionCount === 39 &&
      cmp.mcs51.rawCyclesOrMc === 57 &&
      cmp.mcs51.totalClockCycles === 684 &&
      hazardPipe.verified &&
      hazardPipe.loadUseStalls === 1 &&
      hazardPipe.branchPenaltyCycles === 1;

    results.push({
      id: 'ST-11',
      name: 'Stage 5: RISC vs CISC Comparison & Trace-Derived Pipeline Rules',
      passed,
      measured: `RV32I: ${cmp.rv32i.codeSizeBytes}B, ${cmp.rv32i.instructionCount} inst, ${cmp.rv32i.totalClockCycles} clk (CPI ${cmp.rv32i.cpi.toFixed(2)}) · 8051: ${cmp.mcs51.codeSizeBytes}B, ${cmp.mcs51.instructionCount} inst, ${cmp.mcs51.rawCyclesOrMc} MC / ${cmp.mcs51.totalClockCycles} clk · Hazard stall=${hazardPipe.loadUseStalls}, JAL flush=${hazardPipe.branchPenaltyCycles}`,
      expected: 'RV32I: 72B, 65 inst, 97 clk (sum=55, 6 toggles) · 8051: 23B, 39 inst, 57 MC / 684 clk · Load-use stall=1, JAL flush=1',
      detail: passed
        ? 'Prepared comparison and hazard timing rules verified against core execution traces'
        : `${cmp.rv32i.verificationDetail}; ${cmp.mcs51.verificationDetail}`,
    });
  }

  // 12. Stage 6: Deterministic PDF Report & Exports (Failure Circuit, MCU Circuit, Empty Circuit)
  {
    const fixedDate = new Date('2026-01-15T12:00:00.000Z');
    const bytesEqual = (a: Uint8Array, b: Uint8Array) => {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    };
    const hasPdfHeader = (bytes: Uint8Array) =>
      String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]) === '%PDF-';

    // Case 1: Circuit with failure (unprotected LED across 5V)
    let failComps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 5 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'd1', type: 'led', ref: 'D1', x: 140, y: -30, rotation: 0, props: { color: 'red', maxCurrent: 0.03 } },
    ];
    const failWires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'd1', 'anode', [{ x: 0, y: -30 }, { x: 110, y: -30 }]),
      makeWire('w2', 'd1', 'cathode', 'g1', 'gnd', [{ x: 170, y: -30 }, { x: 170, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    let failSch: CircuitSchematic = { schemaVersion: 1, name: 'Failure Test', components: failComps, wires: failWires };
    const failState = createInitialTransientState(failSch);
    const failEvts: SimEvent[] = [];
    let failRes = solveDC(failSch);
    for (let i = 0; i < 40; i++) {
      const step = stepTransient(failSch, failState, 'realistic', [], 1e-3);
      failEvts.push(...step.newEvents);
      failRes = step.solverResult;
      if (step.newlyFailedIds.includes('d1')) {
        failComps = failComps.map((c) => (c.id === 'd1' ? { ...c, failed: true, failureReason: 'Overcurrent thermal burnout' } : c));
        failSch = { ...failSch, components: failComps };
        break;
      }
    }
    const failPdf1 = buildDeterministicPdfReport({
      schematic: failSch,
      projectName: 'LED Overload Report',
      studentName: 'Ada Lovelace',
      solverResult: failRes,
      thermalStates: failState.thermalStates,
      events: failEvts,
      scopeData: { times: [0, 0.005, 0.01], ch: [[5, 5, 5], [], [], []] },
      probeTargets: [{ channel: 1, label: 'V_BAT' }],
      simTimeMs: failState.simTimeSec * 1000,
      failureMode: 'realistic',
      enabledWidgets: ['gauges', 'health', 'scopeSnapshot'],
      createdDate: fixedDate,
    });
    const failPdf2 = buildDeterministicPdfReport({
      schematic: failSch,
      projectName: 'LED Overload Report',
      studentName: 'Ada Lovelace',
      solverResult: failRes,
      thermalStates: failState.thermalStates,
      events: failEvts,
      scopeData: { times: [0, 0.005, 0.01], ch: [[5, 5, 5], [], [], []] },
      probeTargets: [{ channel: 1, label: 'V_BAT' }],
      simTimeMs: failState.simTimeSec * 1000,
      failureMode: 'realistic',
      enabledWidgets: ['gauges', 'health', 'scopeSnapshot'],
      createdDate: fixedDate,
    });

    // Case 2: Circuit with an MCU + long code listing to verify multi-page pagination
    const rvEx = EXAMPLE_CIRCUITS.find((e) => e.id === 'rv32i_blink')?.create();
    const mcuSch: CircuitSchematic = rvEx
      ? {
          ...rvEx,
          components: rvEx.components.map((c) =>
            c.type === 'rv32i_mcu'
              ? {
                  ...c,
                  props: {
                    ...c.props,
                    program: `${String(c.props.program ?? '')}\n${Array.from({ length: 45 }, (_, idx) => `; padding note line ${idx + 1}`).join('\n')}`,
                  },
                }
              : c
          ),
        }
      : failSch;
    const mcuState = createInitialTransientState(mcuSch);
    const mcuStep = stepTransient(mcuSch, mcuState, 'realistic', [], 2e-3);
    const mcuPdf1 = buildDeterministicPdfReport({
      schematic: mcuSch,
      projectName: 'RV32I MCU Report',
      studentName: 'Ada Lovelace',
      solverResult: mcuStep.solverResult,
      thermalStates: mcuState.thermalStates,
      events: mcuStep.newEvents,
      scopeData: { times: [0, 0.001, 0.002], ch: [[0, 5, 0], [5, 5, 5], [], []] },
      probeTargets: [
        { channel: 1, label: 'P0 LED' },
        { channel: 2, label: 'VCC' },
      ],
      simTimeMs: 2.0,
      failureMode: 'realistic',
      enabledWidgets: ['gauges', 'health', 'mcuWatch', 'scopeSnapshot', 'logicSnapshot', 'archStats'],
      createdDate: fixedDate,
    });
    const mcuPdf2 = buildDeterministicPdfReport({
      schematic: mcuSch,
      projectName: 'RV32I MCU Report',
      studentName: 'Ada Lovelace',
      solverResult: mcuStep.solverResult,
      thermalStates: mcuState.thermalStates,
      events: mcuStep.newEvents,
      scopeData: { times: [0, 0.001, 0.002], ch: [[0, 5, 0], [5, 5, 5], [], []] },
      probeTargets: [
        { channel: 1, label: 'P0 LED' },
        { channel: 2, label: 'VCC' },
      ],
      simTimeMs: 2.0,
      failureMode: 'realistic',
      enabledWidgets: ['gauges', 'health', 'mcuWatch', 'scopeSnapshot', 'logicSnapshot', 'archStats'],
      createdDate: fixedDate,
    });

    // Case 3: Empty circuit
    const emptySch = { ...createBlankCircuit(), name: 'Empty Lab Sheet' };
    const emptyPdf1 = buildDeterministicPdfReport({
      schematic: emptySch,
      projectName: 'Empty Lab Sheet',
      studentName: 'Ada Lovelace',
      solverResult: null,
      thermalStates: {},
      events: [],
      scopeData: { times: [], ch: [[], [], [], []] },
      probeTargets: [],
      simTimeMs: 0,
      failureMode: 'realistic',
      enabledWidgets: ['gauges', 'health'],
      createdDate: fixedDate,
    });
    const emptyPdf2 = buildDeterministicPdfReport({
      schematic: emptySch,
      projectName: 'Empty Lab Sheet',
      studentName: 'Ada Lovelace',
      solverResult: null,
      thermalStates: {},
      events: [],
      scopeData: { times: [], ch: [[], [], [], []] },
      probeTargets: [],
      simTimeMs: 0,
      failureMode: 'realistic',
      enabledWidgets: ['gauges', 'health'],
      createdDate: fixedDate,
    });

    // Validate JSON check rejects bad payload & accepts valid payload
    const badJsonCheck = validateProjectJson('{"schemaVersion":1,"name":"Bad"}');
    const goodJsonCheck = validateProjectJson(JSON.stringify(failSch));

    const passed =
      hasPdfHeader(failPdf1.pdfBytes) &&
      hasPdfHeader(mcuPdf1.pdfBytes) &&
      hasPdfHeader(emptyPdf1.pdfBytes) &&
      bytesEqual(failPdf1.pdfBytes, failPdf2.pdfBytes) &&
      bytesEqual(mcuPdf1.pdfBytes, mcuPdf2.pdfBytes) &&
      bytesEqual(emptyPdf1.pdfBytes, emptyPdf2.pdfBytes) &&
      !failPdf1.isEmptyCircuit &&
      failPdf1.sections.some((s) => s.includes('Failure Log')) &&
      mcuPdf1.pageCount >= 2 &&
      mcuPdf1.sections.some((s) => s.includes('Code Listing')) &&
      emptyPdf1.isEmptyCircuit &&
      emptyPdf1.sections.includes('Empty Circuit Notice') &&
      emptyPdf1.pageCount === 1 &&
      !badJsonCheck.ok &&
      goodJsonCheck.ok;

    results.push({
      id: 'ST-12',
      stage: 'Stage 6',
      name: 'Stage 6: Deterministic PDF Reports (Failure, MCU Paginated, Empty) & JSON Validation',
      passed,
      measured: `Fail=${failPdf1.pageCount}p (${failPdf1.pdfBytes.length}B), MCU=${mcuPdf1.pageCount}p (${mcuPdf1.pdfBytes.length}B), Empty=${emptyPdf1.pageCount}p (${emptyPdf1.pdfBytes.length}B) · Deterministic=YES`,
      expected: 'All 3 PDFs valid & byte-identical on repeat, MCU code paginates (>=2p), Empty shows clear notice, JSON validation passes',
      detail: passed
        ? 'Verified deterministic byte output and multi-page pagination across all 3 circuits'
        : `Fail=${hasPdfHeader(failPdf1.pdfBytes)}, MCU pages=${mcuPdf1.pageCount}, Empty=${emptyPdf1.isEmptyCircuit}`,
    });

    // 12D. Stage 6: Dashboard Widgets, Vector SVG Export & MCU Source Artifacts
    const gauges = computeGaugeMetrics(mcuSch, mcuStep.solverResult);
    const health = computeHealthSummary(failSch, failRes, failState.thermalStates);
    const scopeSnap = computeScopeSummary(
      { times: [0, 0.001, 0.002], ch: [[0, 5, 0], [5, 5, 5], [], []] },
      [
        { channel: 1, label: 'P0 LED' },
        { channel: 2, label: 'VCC' },
      ]
    );
    const logicSnap = computeLogicSummary(
      { times: [0, 0.001, 0.002], ch: [[0, 5, 0], [5, 5, 5], [], []] },
      [
        { channel: 1, label: 'P0 LED' },
        { channel: 2, label: 'VCC' },
      ]
    );
    const svgOut = buildExportSvgString({
      schematic: mcuSch,
      projectName: 'RV32I Export Check',
      studentName: 'Ada Lovelace',
      svgViewportElement: null,
      dateStr: '2026-01-15',
    });
    const mcuArtifacts = collectMcuSourceArtifacts(mcuSch);
    const serializedJson = serializeValidatedProjectJson(mcuSch);

    const exportDashPassed =
      gauges.length >= 2 &&
      health.failedCount >= 1 &&
      health.statusLabel === 'Faulted' &&
      scopeSnap.channels.length === 2 &&
      logicSnap.channels.length === 2 &&
      svgOut.svgString.includes('<svg') &&
      svgOut.svgString.includes('Ada Lovelace') &&
      mcuArtifacts.length >= 1 &&
      mcuArtifacts[0].filename.endsWith('.s') &&
      validateProjectJson(serializedJson).ok;

    results.push({
      id: 'ST-12D',
      stage: 'Stage 6',
      name: 'Stage 6: Dashboard Aggregation, SVG Export & Firmware Source Extraction',
      passed: exportDashPassed,
      measured: `Gauges=${gauges.length}, Health=${health.statusLabel}, SVG=${svgOut.svgString.length} chars, Sources=${mcuArtifacts.length}`,
      expected: 'Dashboard metrics populated, SVG valid with title strip, source file & validated JSON ready',
      detail: exportDashPassed
        ? 'Verified client-side dashboard metrics, SVG generator, and MCU source bundle'
        : 'Dashboard or SVG/source export check failed',
    });
  }

  // 3S. Stage 3: Oscilloscope Measurements & Radix-2 FFT Spectrum Check
  {
    const times: number[] = [];
    const values: number[] = [];
    const n = 512;
    const totalSec = 0.02; // 20 ms -> 20 cycles of 1 kHz
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * totalSec;
      times.push(t);
      values.push(2.5 * Math.sin(2 * Math.PI * 1000 * t));
    }
    const meas = computeMeasurements(times, values, 0, totalSec);
    const fft = computeFFT(times, values, 0, totalSec, 512);
    const fMeas = meas?.frequencyHz ?? 0;
    const vpp = meas?.peakToPeak ?? 0;
    const vrms = meas?.rms ?? 0;
    const fPeak = fft?.peakFreqHz ?? 0;
    const passed =
      meas !== null &&
      fft !== null &&
      Math.abs(fMeas - 1000) <= 15 &&
      Math.abs(vpp - 5.0) <= 0.05 &&
      Math.abs(vrms - 2.5 / Math.SQRT2) <= 0.05 &&
      Math.abs(fPeak - 1000) <= 60;

    results.push({
      id: 'ST-3S',
      stage: 'Stage 3',
      name: 'Stage 3: Scope Measurements & Radix-2 FFT Peak (1 kHz, 5 Vpp Sine)',
      passed,
      measured: `f=${fMeas.toFixed(1)} Hz, Vpp=${vpp.toFixed(3)} V, Vrms=${vrms.toFixed(3)} V, FFT peak=${fPeak.toFixed(1)} Hz`,
      expected: 'f = 1000 Hz (±15 Hz), Vpp = 5.00 V, Vrms = 1.768 V, FFT peak ≈ 1000 Hz',
      detail: passed ? 'Waveform measurement and Hann-windowed FFT verified' : 'Measurement or FFT deviation out of tolerance',
    });
  }

  // 13. Stage 7: 7 Guided Lessons Catalog & 60-Part Solver Performance Budget
  {
    let lessonsValid = GUIDED_LESSONS.length === 7;
    let totalSteps = 0;
    for (const lesson of GUIDED_LESSONS) {
      const sch = lesson.createCircuit();
      const dc = solveDC(sch);
      if (!dc.ok) lessonsValid = false;
      const zeroMilestones: LessonMilestones = {
        assembledMcu: false,
        steppedMcu: false,
        visitedArchitecture: false,
        toggledWidget: false,
        exportedCount: 0,
        sawOverloadOrFailure: false,
      };
      const initCtx: LessonCheckContext = {
        schematic: sch,
        solverResult: dc,
        thermalStates: {},
        events: [],
        overlays: { voltage: false, current: true, values: true, light: true, health: true },
        dockOpen: true,
        dockTab: lesson.defaultDockTab ?? 'scope',
        selectedCompIds: [],
        probeTargets: [],
        scopeSampleCount: 0,
        milestones: zeroMilestones,
      };
      for (const s of lesson.steps) {
        totalSteps++;
        // Ensure check runs cleanly without throwing
        void s.check(initCtx);
      }
    }

    // Build 60-part circuit (FG1 + GND1 + 19 stages x 3 parts + SCOPE1 = 60 parts) and measure runtime
    const perfComps: ComponentInstance[] = [
      { id: 'p_fg', type: 'function_gen', ref: 'FG1', x: 0, y: 0, rotation: 0, props: { waveform: 'sine', frequency: 500, amplitude: 5, offset: 2.5, dutyCycle: 50, outputImpedance: 10, enabled: true } },
      { id: 'p_gnd', type: 'ground', ref: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ];
    const perfWires: WireInstance[] = [
      makeWire('pw_g', 'p_fg', 'neg', 'p_gnd', 'gnd', [{ x: 40, y: 10 }, { x: 0, y: 60 }]),
    ];
    for (let i = 0; i < 19; i++) {
      const rx = 120 + i * 80;
      const rid = `p_r${i}`;
      const cid = `p_c${i}`;
      const did = `p_d${i}`;
      perfComps.push(
        { id: rid, type: 'resistor', ref: `R${i + 1}`, x: rx, y: -10, rotation: 0, props: { resistance: 1000, powerRating: 0.25 } },
        { id: cid, type: 'capacitor', ref: `C${i + 1}`, x: rx + 30, y: 30, rotation: 90, props: { capacitance: 1e-6, esr: 0.2, kind: 'ceramic', maxVoltage: 50, initialVoltage: 0 } },
        { id: did, type: 'led', ref: `D${i + 1}`, x: rx + 60, y: 30, rotation: 90, props: { color: 'red', maxCurrent: 0.03 } }
      );
      perfWires.push(
        makeWire(`pw_s${i}`, i === 0 ? 'p_fg' : `p_r${i - 1}`, i === 0 ? 'pos' : 'b', rid, 'a', [{ x: rx - 40, y: -10 }, { x: rx - 20, y: -10 }]),
        makeWire(`pw_rc${i}`, rid, 'b', cid, 'a', [{ x: rx + 20, y: -10 }, { x: rx + 30, y: 0 }]),
        makeWire(`pw_rd${i}`, rid, 'b', did, 'anode', [{ x: rx + 20, y: -10 }, { x: rx + 60, y: 0 }]),
        makeWire(`pw_cg${i}`, cid, 'b', 'p_gnd', 'gnd', [{ x: rx + 30, y: 60 }, { x: 0, y: 60 }]),
        makeWire(`pw_dg${i}`, did, 'cathode', 'p_gnd', 'gnd', [{ x: rx + 60, y: 60 }, { x: 0, y: 60 }])
      );
    }
    perfComps.push({ id: 'p_pr', type: 'scope_probe', ref: 'CH1', x: 1640, y: -10, rotation: 0, props: { channel: 1 } });
    perfWires.push(makeWire('pw_pr', 'p_r18', 'b', 'p_pr', 'in', [{ x: 1580, y: -10 }, { x: 1620, y: -10 }]));

    const perfSch: CircuitSchematic = { schemaVersion: 1, name: 'Stage 7 60-Part Perf', components: perfComps, wires: perfWires };
    const t0 = performance.now();
    const perfDc = solveDC(perfSch);
    const dcMs = performance.now() - t0;

    const perfState = createInitialTransientState(perfSch);
    const probes = [{ channel: 1 as const, componentId: 'p_pr', pinId: 'in', label: 'CH1' }];
    const t1 = performance.now();
    let perfOk = perfDc.ok;
    for (let i = 0; i < 50; i++) {
      const out = stepTransient(perfSch, perfState, 'realistic', probes, 1e-4);
      if (!out.solverResult.ok) {
        perfOk = false;
        break;
      }
    }
    const transMs = performance.now() - t1;
    const perStepMs = transMs / 50;

    const passed =
      lessonsValid &&
      totalSteps >= 21 &&
      perfComps.length === 60 &&
      perfOk &&
      dcMs < 200 &&
      perStepMs < 15;

    results.push({
      id: 'ST-13',
      stage: 'Stage 7',
      name: 'Stage 7: 7 Guided Lessons & 60-Part Benchmark (DC + 50 Transient Steps)',
      passed,
      measured: `Lessons=${GUIDED_LESSONS.length} (${totalSteps} checks), 60-part DC=${dcMs.toFixed(2)} ms, Transient=${perStepMs.toFixed(3)} ms/step`,
      expected: '7 valid lessons, 60 parts solved cleanly (DC < 200 ms, Transient < 15 ms/step)',
      detail: passed
        ? 'All 7 guided lessons validated cleanly and 60-part solver benchmark within budget'
        : `lessonsValid=${lessonsValid}, perfOk=${perfOk}, dcMs=${dcMs.toFixed(2)}, perStepMs=${perStepMs.toFixed(3)}`,
    });
  }

  // 14. ST-Z1 (Stage 1): Zener Diode Reverse Breakdown Regulation (5.1 V)
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 470, powerRating: 0.5 } },
      { id: 'dz1', type: 'zener_diode', ref: 'DZ1', x: 180, y: 0, rotation: 270, props: { zenerVoltage: 5.1, maxPower: 0.5 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'dz1', 'cathode', [{ x: 140, y: -30 }, { x: 180, y: -30 }]),
      makeWire('w3', 'dz1', 'anode', 'g1', 'gnd', [{ x: 180, y: 30 }, { x: 180, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const sol = solveDC({ schemaVersion: 1, name: 'Test Z1 Zener', components: comps, wires });
    const vZ = sol.pinVoltages['dz1.cathode'] ?? NaN;
    const passed = sol.ok && vZ >= 4.95 && vZ <= 5.25;
    results.push({
      id: 'ST-Z1',
      stage: 'Stage 1',
      name: 'Zener Diode 5.1 V Reverse Breakdown Regulation',
      passed,
      measured: `Vz=${vZ.toFixed(3)} V`,
      expected: '4.95 V <= Vz <= 5.25 V (~5.1 V nominal)',
      detail: passed ? 'Zener clamped reverse voltage near Vz=5.1 V' : `Unexpected Zener voltage ${vZ}`,
    });
  }

  // 15. ST-OA1 (Stage 1): Op-Amp Non-Inverting Gain & Rail Clipping
  {
    const makeOa = (vIn: number): CircuitSchematic => ({
      schemaVersion: 1,
      name: 'Test OA1 Non-Inverting',
      components: [
        { id: 'vcc', type: 'battery', ref: 'V1', x: -100, y: 0, rotation: 0, props: { voltage: 10, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'vin', type: 'battery', ref: 'V2', x: 0, y: 0, rotation: 0, props: { voltage: vIn, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
        { id: 'u1', type: 'op_amp', ref: 'U1', x: 140, y: 0, rotation: 0, props: { gain: 100000, maxVoltage: 36, maxCurrent: 0.04 } },
        { id: 'rf', type: 'resistor', ref: 'R1', x: 140, y: 100, rotation: 0, props: { resistance: 10000, powerRating: 0.25 } },
        { id: 'rg', type: 'resistor', ref: 'R2', x: 60, y: 100, rotation: 0, props: { resistance: 10000, powerRating: 0.25 } },
      ],
      wires: [
        makeWire('w1', 'vcc', 'pos', 'u1', 'vcc', [{ x: -100, y: -30 }, { x: -100, y: -60 }, { x: 140, y: -60 }, { x: 140, y: -30 }]),
        makeWire('w2', 'vcc', 'neg', 'g1', 'gnd', [{ x: -100, y: 30 }, { x: -100, y: 60 }, { x: 0, y: 60 }]),
        makeWire('w3', 'vin', 'pos', 'u1', 'in_pos', [{ x: 0, y: -30 }, { x: 100, y: -30 }, { x: 100, y: -10 }]),
        makeWire('w4', 'vin', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 60 }]),
        makeWire('w5', 'u1', 'vee', 'g1', 'gnd', [{ x: 140, y: 30 }, { x: 140, y: 60 }, { x: 0, y: 60 }]),
        makeWire('w6', 'u1', 'out', 'rf', 'b', [{ x: 180, y: 0 }, { x: 180, y: 100 }]),
        makeWire('w7', 'rf', 'a', 'u1', 'in_neg', [{ x: 100, y: 100 }, { x: 100, y: 10 }]),
        makeWire('w8', 'rg', 'b', 'u1', 'in_neg', [{ x: 100, y: 100 }, { x: 100, y: 10 }]),
        makeWire('w9', 'rg', 'a', 'g1', 'gnd', [{ x: 20, y: 100 }, { x: 20, y: 60 }, { x: 0, y: 60 }]),
      ],
    });
    const linSol = solveDC(makeOa(1.5));
    const clipSol = solveDC(makeOa(7.0));
    const vLin = linSol.pinVoltages['u1.out'] ?? NaN;
    const vClip = clipSol.pinVoltages['u1.out'] ?? NaN;
    const passed = linSol.ok && clipSol.ok && Math.abs(vLin - 3.0) < 0.05 && vClip >= 9.7 && vClip <= 10.05;
    results.push({
      id: 'ST-OA1',
      stage: 'Stage 1',
      name: 'Op-Amp Non-Inverting Gain (×2) & Supply Rail Clipping',
      passed,
      measured: `Vin=1.5V->Vout=${vLin.toFixed(3)} V, Vin=7.0V->Vout=${vClip.toFixed(3)} V`,
      expected: 'Vout(1.5V) ≈ 3.000 V, Vout(7.0V) clipped near 10 V rail',
      detail: passed ? 'Linear closed-loop gain and upper-rail saturation verified' : 'Op-amp linear gain or clipping out of tolerance',
    });
  }

  // 16. ST-LG1 (Stage 1): CMOS Logic Gate Truth Table (AND 5V & XOR 3.3V)
  {
    const makeGate = (gateType: string, logicFamily: string, vA: number, vB: number): CircuitSchematic => ({
      schemaVersion: 1,
      name: 'Test LG1 Logic Gate',
      components: [
        { id: 'va', type: 'battery', ref: 'V1', x: -100, y: 0, rotation: 0, props: { voltage: vA, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'vb', type: 'battery', ref: 'V2', x: 0, y: 0, rotation: 0, props: { voltage: vB, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
        { id: 'u1', type: 'logic_gate', ref: 'U1', x: 140, y: 0, rotation: 0, props: { gateType, logicFamily, maxCurrent: 0.05 } },
      ],
      wires: [
        makeWire('w1', 'va', 'pos', 'u1', 'in_a', [{ x: -100, y: -30 }, { x: -100, y: -50 }, { x: 100, y: -50 }, { x: 100, y: -10 }]),
        makeWire('w2', 'vb', 'pos', 'u1', 'in_b', [{ x: 0, y: -30 }, { x: 60, y: -30 }, { x: 60, y: 10 }, { x: 100, y: 10 }]),
        makeWire('w3', 'va', 'neg', 'g1', 'gnd', [{ x: -100, y: 30 }, { x: -100, y: 60 }, { x: 0, y: 60 }]),
        makeWire('w4', 'vb', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 60 }]),
      ],
    });
    const and01 = solveDC(makeGate('AND', 'cmos_5v', 5, 0)).pinVoltages['u1.out'] ?? NaN;
    const and11 = solveDC(makeGate('AND', 'cmos_5v', 5, 5)).pinVoltages['u1.out'] ?? NaN;
    const xor10 = solveDC(makeGate('XOR', 'cmos_3v3', 3.3, 0)).pinVoltages['u1.out'] ?? NaN;
    const xor11 = solveDC(makeGate('XOR', 'cmos_3v3', 3.3, 3.3)).pinVoltages['u1.out'] ?? NaN;
    const passed = and01 < 0.1 && and11 > 4.9 && xor10 > 3.2 && xor11 < 0.1;
    results.push({
      id: 'ST-LG1',
      stage: 'Stage 1',
      name: 'CMOS Logic Gates (5 V AND & 3.3 V XOR Truth Tables)',
      passed,
      measured: `AND(1,0)=${and01.toFixed(2)}V, AND(1,1)=${and11.toFixed(2)}V · XOR33(1,0)=${xor10.toFixed(2)}V, XOR33(1,1)=${xor11.toFixed(2)}V`,
      expected: 'AND: 0V / 5.0V · XOR(3.3V): 3.3V / 0V',
      detail: passed ? '5 V and 3.3 V CMOS output levels verified' : 'Logic gate output levels deviated from CMOS thresholds',
    });
  }

  // 17. ST-POT1 (Stage 1): Potentiometer Sweep & Ideal VOLTAGE_LOOP Pre-Check
  {
    const makePot = (wiper: number): CircuitSchematic => ({
      schemaVersion: 1,
      name: 'Test POT1 Divider',
      components: [
        { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10, internalResistance: 0.001, maxCurrent: 2 } },
        { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
        { id: 'rv1', type: 'potentiometer', ref: 'RV1', x: 100, y: 0, rotation: 0, props: { resistance: 10000, wiper, powerRating: 0.25 } },
      ],
      wires: [
        makeWire('w1', 'v1', 'pos', 'rv1', 'a', [{ x: 0, y: -30 }, { x: 60, y: 0 }]),
        makeWire('w2', 'rv1', 'b', 'g1', 'gnd', [{ x: 140, y: 0 }, { x: 140, y: 60 }, { x: 0, y: 60 }]),
        makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 60 }]),
      ],
    });
    const v25 = solveDC(makePot(25)).pinVoltages['rv1.wiper'] ?? NaN;
    const v75 = solveDC(makePot(75)).pinVoltages['rv1.wiper'] ?? NaN;

    const loopSch: CircuitSchematic = {
      schemaVersion: 1,
      name: 'Test Voltage Loop',
      components: [
        { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0, maxCurrent: 2 } },
        { id: 'v2', type: 'battery', ref: 'V2', x: 80, y: 0, rotation: 0, props: { voltage: 9, internalResistance: 0, maxCurrent: 2 } },
        { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      ],
      wires: [
        makeWire('w1', 'v1', 'pos', 'v2', 'pos', [{ x: 0, y: -30 }, { x: 80, y: -30 }]),
        makeWire('w2', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
        makeWire('w3', 'v2', 'neg', 'g1', 'gnd', [{ x: 80, y: 30 }, { x: 0, y: 40 }]),
      ],
    };
    const loopRes = solveDC(loopSch);
    const hasVLoop = !loopRes.ok && loopRes.diagnostics.some((d) => d.code === 'VOLTAGE_LOOP');

    const passed = Math.abs(v25 - 7.5) < 0.05 && Math.abs(v75 - 2.5) < 0.05 && hasVLoop;
    results.push({
      id: 'ST-POT1',
      stage: 'Stage 1',
      name: 'Potentiometer Wiper Divider Sweep & Ideal VOLTAGE_LOOP Pre-Check',
      passed,
      measured: `W(25%)=${v25.toFixed(3)} V, W(75%)=${v75.toFixed(3)} V · VOLTAGE_LOOP=${hasVLoop ? 'REJECTED' : 'MISSED'}`,
      expected: 'W(25%)=7.50 V, W(75%)=2.50 V · VOLTAGE_LOOP pre-check rejects ideal loop',
      detail: passed ? 'Potentiometer wiper tap ratio and VOLTAGE_LOOP diagnostic verified' : 'Potentiometer divider or VOLTAGE_LOOP pre-check failed',
    });
  }

  // 18. ST-F1 (Stage 2): Fuse I²t Thermal Blow Under Overcurrent Fault
  {
    let comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.05, maxCurrent: 20 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'f1', type: 'fuse', ref: 'F1', x: 100, y: -30, rotation: 0, props: { currentRating: 0.5, i2tRating: 0.05 } },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 200, y: -30, rotation: 0, props: { resistance: 1, powerRating: 100 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'f1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'f1', 'b', 'r1', 'a', [{ x: 140, y: -30 }, { x: 160, y: -30 }]),
      makeWire('w3', 'r1', 'b', 'g1', 'gnd', [{ x: 240, y: -30 }, { x: 240, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    let sch: CircuitSchematic = { schemaVersion: 1, name: 'Test F1 Fuse I2t', components: comps, wires };
    const tState = createInitialTransientState(sch);
    const evts: SimEvent[] = [];
    let blownAtMs = -1;
    let postI = NaN;
    for (let i = 0; i < 40; i++) {
      const step = stepTransient(sch, tState, 'realistic', [], 5e-4);
      evts.push(...step.newEvents);
      if (step.newlyFailedIds.includes('f1')) {
        blownAtMs = tState.simTimeSec * 1000;
        comps = comps.map((c) => (c.id === 'f1' ? { ...c, failed: true, failureReason: 'Fuse blown (I²t exceeded)' } : c));
        sch = { ...sch, components: comps };
        const postStep = stepTransient(sch, tState, 'realistic', [], 5e-4);
        postI = Math.abs(postStep.solverResult.telemetry['r1']?.currentThrough ?? NaN);
        break;
      }
    }
    const hasEvt = evts.some((e) => e.severity === 'error' && e.componentId === 'f1');
    const passed = blownAtMs > 0 && blownAtMs < 5 && postI < 1e-5 && hasEvt;
    results.push({
      id: 'ST-F1',
      stage: 'Stage 2',
      name: 'Fuse I²t Energy Integration & Open-Circuit Fault Clearance',
      passed,
      measured: `Blown at t=${blownAtMs.toFixed(2)} ms, post-blow I=${(postI * 1e6).toFixed(2)} µA, event=${hasEvt ? 'YES' : 'NO'}`,
      expected: 'Fuse blows near ~2 ms (I²t >= 0.05 A²s at ~4.7 A), post-blow I < 10 µA',
      detail: passed ? 'Fuse I²t thermal blow opened circuit cleanly' : 'Fuse did not blow within expected I²t interval',
    });
  }

  // 19. ST-FM1 (Stage 2): failureMode === "off" Logs Overload Without Destroying Part
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 9, internalResistance: 0.1, maxCurrent: 10 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 10, powerRating: 0.25 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'g1', 'gnd', [{ x: 140, y: -30 }, { x: 140, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const sch: CircuitSchematic = { schemaVersion: 1, name: 'Test FM1 Failure Off', components: comps, wires };
    const tState = createInitialTransientState(sch);
    let anyFailed = false;
    let lastOpState = '';
    for (let i = 0; i < 40; i++) {
      const step = stepTransient(sch, tState, 'off', [], 0.05);
      if (step.newlyFailedIds.length > 0) anyFailed = true;
      lastOpState = step.solverResult.telemetry['r1']?.operatingState ?? '';
    }
    const passed = !anyFailed && lastOpState === 'OVERLOADED';
    results.push({
      id: 'ST-FM1',
      stage: 'Stage 2',
      name: 'Failure Mode "Off" Keeps Circuit Intact While Reporting OVERLOADED',
      passed,
      measured: `newlyFailed=${anyFailed ? 'YES' : 'NONE'}, R1 state=${lastOpState}`,
      expected: 'newlyFailed=NONE, R1 state=OVERLOADED (no destructive burnout)',
      detail: passed ? 'FailureMode=off preserved resistor under 8 W overload' : 'FailureMode=off either failed component or missed overload state',
    });
  }

  // 20. ST-L1 (Stage 3): Inductor RL Step Response (τ = L / R = 1 ms)
  {
    const comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.001, maxCurrent: 5 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      { id: 'r1', type: 'resistor', ref: 'R1', x: 100, y: -30, rotation: 0, props: { resistance: 10, powerRating: 5 } },
      { id: 'l1', type: 'inductor', ref: 'L1', x: 200, y: -30, rotation: 0, props: { inductance: 10e-3, dcr: 0.001, maxCurrent: 5, initialCurrent: 0 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'r1', 'a', [{ x: 0, y: -30 }, { x: 60, y: -30 }]),
      makeWire('w2', 'r1', 'b', 'l1', 'a', [{ x: 140, y: -30 }, { x: 160, y: -30 }]),
      makeWire('w3', 'l1', 'b', 'g1', 'gnd', [{ x: 240, y: -30 }, { x: 240, y: 40 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
    ];
    const sch: CircuitSchematic = { schemaVersion: 1, name: 'Test L1 RL Step', components: comps, wires };
    const tState = createInitialTransientState(sch);
    tState.dt = 10e-6;
    let iAt1ms = 0;
    while (tState.simTimeSec < 1e-3 - 1e-9) {
      const rem = 1e-3 - tState.simTimeSec;
      const out = stepTransient(sch, tState, 'realistic', [], Math.min(20e-6, rem));
      iAt1ms = Math.abs(out.solverResult.telemetry['l1']?.currentThrough ?? 0);
    }
    const iTheory = 0.5 * (1 - Math.exp(-1));
    const errPct = (Math.abs(iAt1ms - iTheory) / iTheory) * 100;
    const passed = errPct < 2.0;
    results.push({
      id: 'ST-L1',
      stage: 'Stage 3',
      name: 'Inductor RL Step Response (10 mH + 10 Ω at t = τ = 1 ms)',
      passed,
      measured: `I(1 ms)=${(iAt1ms * 1000).toFixed(2)} mA (err ${errPct.toFixed(2)}%)`,
      expected: `I(1 ms) ≈ ${(iTheory * 1000).toFixed(2)} mA (500 mA × 63.21%, < 2% error)`,
      detail: passed ? 'Trapezoidal companion inductor integration matches analytical RL curve' : `RL error ${errPct.toFixed(2)}% > 2%`,
    });
  }

  // 21. ST-10C (Stage 4): RV32I UART RX Echo & P4/INT0 External Interrupt Wake
  {
    const prog = `
      li s0, UART_STAT
      li s1, UART_RX
      li s2, UART_TX
    wait_rx:
      lw t0, 0(s0)
      andi t0, t0, 2
      beq t0, zero, wait_rx
      lw t1, 0(s1)
      sw t1, 0(s2)
      li s3, IRQ_EN
      li t2, 2
      sw t2, 0(s3)
      wfi
      li t1, 33
      sw t1, 0(s2)
    done:
      j done
    `;
    let comps: ComponentInstance[] = [
      { id: 'v1', type: 'battery', ref: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5, internalResistance: 0.05, maxCurrent: 2 } },
      { id: 'g1', type: 'ground', ref: 'GND1', x: 0, y: 60, rotation: 0, props: {} },
      {
        id: 'u1',
        type: 'rv32i_mcu',
        ref: 'U1',
        x: 200,
        y: 0,
        rotation: 0,
        props: { clockHz: '10000', vBrownOut: 2.7, maxVoltage: 6.0, maxPinCurrent: 0.025, pinResistance: 100, program: prog },
      },
      { id: 'sw1', type: 'spst_switch', ref: 'SW1', x: 340, y: -100, rotation: 0, props: { closed: false, maxCurrent: 2 } },
    ];
    const wires: WireInstance[] = [
      makeWire('w1', 'v1', 'pos', 'u1', 'vcc', [{ x: 0, y: -30 }, { x: 140, y: -50 }]),
      makeWire('w2', 'u1', 'gnd', 'g1', 'gnd', [{ x: 140, y: -30 }, { x: 0, y: 40 }]),
      makeWire('w3', 'v1', 'neg', 'g1', 'gnd', [{ x: 0, y: 30 }, { x: 0, y: 40 }]),
      makeWire('w4', 'v1', 'pos', 'sw1', 'a', [{ x: 0, y: -30 }, { x: 0, y: -100 }, { x: 310, y: -100 }]),
      makeWire('w5', 'sw1', 'b', 'u1', 'p4', [{ x: 370, y: -100 }, { x: 400, y: -100 }, { x: 400, y: 10 }, { x: 260, y: 10 }]),
    ];
    let sch: CircuitSchematic = { schemaVersion: 1, name: 'Test 10C UART RX & INT0 Wake', components: comps, wires };
    const tState = createInitialTransientState(sch);
    pushMcuUartRxInState(sch, tState, 'u1', 'Z');
    let sawSleep = false;
    for (let i = 0; i < 40; i++) {
      const out = stepTransient(sch, tState, 'realistic', [], 1e-3);
      if (out.solverResult.telemetry['u1']?.mcu?.sleeping) {
        sawSleep = true;
        break;
      }
    }
    // Close SW1 to trigger rising edge on P4/INT0
    comps = comps.map((c) => (c.id === 'sw1' ? { ...c, props: { ...c.props, closed: true } } : c));
    sch = { ...sch, components: comps };
    let afterWakeOut = stepTransient(sch, tState, 'realistic', [], 1e-3);
    for (let i = 0; i < 20; i++) {
      afterWakeOut = stepTransient(sch, tState, 'realistic', [], 1e-3);
    }
    const snap = afterWakeOut.solverResult.telemetry['u1']?.mcu;
    const uartTx = snap?.uartTxText ?? '';
    const passed = sawSleep && snap?.sleeping === false && uartTx === 'Z!';
    results.push({
      id: 'ST-10C',
      stage: 'Stage 4',
      name: 'RV32I UART RX Echo & P4/INT0 Rising-Edge WFI Wake',
      passed,
      measured: `Slept=${sawSleep ? 'YES' : 'NO'}, Woke=${snap?.sleeping === false ? 'YES' : 'NO'}, UART="${uartTx}"`,
      expected: 'Slept=YES, Woke=YES on P4 rising edge, UART="Z!"',
      detail: passed ? 'UART RX dequeue and P4/INT0 WFI wakeup verified' : `UART="${uartTx}", sleeping=${snap?.sleeping}`,
    });
  }

  return results;
}

export function inferStageLabel(res: SelfTestCaseResult): string {
  if (res.stage) return res.stage;
  if (['ST-1', 'ST-2', 'ST-Z1', 'ST-OA1', 'ST-LG1', 'ST-POT1'].includes(res.id)) return 'Stage 1';
  if (['ST-5', 'ST-6', 'ST-7', 'ST-8', 'ST-9', 'ST-F1', 'ST-FM1'].includes(res.id)) return 'Stage 2';
  if (['ST-3', 'ST-3S', 'ST-4', 'ST-5T', 'ST-6T', 'ST-C1', 'ST-D1', 'ST-M1', 'ST-R1', 'ST-L1'].includes(res.id)) {
    return 'Stage 3';
  }
  if (res.id.startsWith('ST-10')) return 'Stage 4';
  if (res.id === 'ST-11') return 'Stage 5';
  if (res.id.startsWith('ST-12')) return 'Stage 6';
  return 'Stage 7';
}

export function formatSelfTestReportText(
  results: SelfTestCaseResult[],
  generatedAt: Date = new Date()
): string {
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const lines: string[] = [
    'VoltBench Verification & Self-Test Report',
    '========================================',
    `Generated: ${generatedAt.toISOString()}`,
    `Summary: ${passed}/${total} passed (${passed === total ? 'ALL PASSED' : 'FAILURES DETECTED'})`,
    '',
  ];

  for (const r of results) {
    const stage = inferStageLabel(r);
    lines.push(`[${r.passed ? 'PASS' : 'FAIL'}] ${r.id} (${stage}) — ${r.name}`);
    lines.push(`  Measured: ${r.measured}`);
    lines.push(`  Expected: ${r.expected}`);
    if (r.detail) lines.push(`  Detail:   ${r.detail}`);
    lines.push('');
  }

  return lines.join('\n');
}

export const runStage1SelfTests = runAllSelfTests;


