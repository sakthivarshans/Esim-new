import { solveDC } from './dcSolver';
import { stepThermalModel } from './thermalModel';
import { createInitialTransientState, stepTransient } from './transientSolver';
import type { CircuitSchematic, ComponentInstance, SimEvent, ThermalPartState, WireInstance } from './types';

export interface SelfTestCaseResult {
  id: string;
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

  return results;
}

export const runStage1SelfTests = runAllSelfTests;

