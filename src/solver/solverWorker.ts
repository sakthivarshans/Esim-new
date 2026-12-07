import type { AssembleResult, McuSnapshot } from '../cpu/types';
import { solveDC } from './dcSolver';
import {
  buildMcuOverridesFromState,
  createInitialTransientState,
  loadMcuProgramInState,
  pushMcuUartRxInState,
  resetMcuInState,
  stepMcuInstructionOnce,
  stepTransient,
  TransientState,
} from './transientSolver';
import type {
  CircuitSchematic,
  FailureModeSetting,
  ProbeTarget,
  SimEvent,
  SolverResult,
  ThermalPartState,
} from './types';

export type SolverWorkerRequest =
  | { type: 'SOLVE_DC'; id: number; schematic: CircuitSchematic }
  | { type: 'TRANSIENT_RESET'; id: number; schematic: CircuitSchematic }
  | { type: 'TRANSIENT_SYNC'; schematic: CircuitSchematic }
  | {
      type: 'TRANSIENT_BATCH';
      id: number;
      schematic: CircuitSchematic;
      targetSimDeltaSec: number;
      maxWallMs: number;
      failureMode: FailureModeSetting;
      probeTargets: ProbeTarget[];
    }
  | {
      type: 'MCU_LOAD_PROGRAM';
      id: number;
      schematic: CircuitSchematic;
      componentId: string;
      program: string;
    }
  | {
      type: 'MCU_STEP_INSTRUCTION';
      id: number;
      schematic: CircuitSchematic;
      componentId: string;
    }
  | {
      type: 'MCU_RESET_CORE';
      id: number;
      schematic: CircuitSchematic;
      componentId: string;
    }
  | {
      type: 'MCU_UART_RX';
      id: number;
      schematic: CircuitSchematic;
      componentId: string;
      text: string;
    };

export type SolverWorkerResponse =
  | { type: 'DC_RESULT'; id: number; result: SolverResult }
  | {
      type: 'TRANSIENT_BATCH_RESULT';
      id: number;
      result: SolverResult;
      simTimeMs: number;
      achievedSimDeltaSec: number;
      thermalStates: Record<string, ThermalPartState>;
      newlyFailed: { id: string; reason?: string }[];
      newEvents: SimEvent[];
      times: Float64Array;
      ch0: Float64Array;
      ch1: Float64Array;
      ch2: Float64Array;
      ch3: Float64Array;
    }
  | {
      type: 'MCU_ACTION_RESULT';
      id: number;
      componentId: string;
      assembleResult?: AssembleResult;
      snapshot?: McuSnapshot;
      solverResult?: SolverResult;
    };

let transientState: TransientState | null = null;

self.onmessage = (event: MessageEvent<SolverWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'SOLVE_DC') {
      const overrides = transientState
        ? buildMcuOverridesFromState(msg.schematic, transientState)
        : undefined;
      const result = solveDC(msg.schematic, overrides);
      const response: SolverWorkerResponse = { type: 'DC_RESULT', id: msg.id, result };
      self.postMessage(response);
      return;
    }

    if (msg.type === 'TRANSIENT_RESET') {
      transientState = createInitialTransientState(msg.schematic);
      const overrides = buildMcuOverridesFromState(msg.schematic, transientState);
      const result = solveDC(msg.schematic, overrides);
      const response: SolverWorkerResponse = { type: 'DC_RESULT', id: msg.id, result };
      self.postMessage(response);
      return;
    }

    if (msg.type === 'TRANSIENT_SYNC') {
      if (!transientState) {
        transientState = createInitialTransientState(msg.schematic);
      }
      return;
    }

    if (msg.type === 'MCU_LOAD_PROGRAM') {
      if (!transientState) {
        transientState = createInitialTransientState(msg.schematic);
      }
      const out = loadMcuProgramInState(msg.schematic, transientState, msg.componentId, msg.program);
      self.postMessage({
        type: 'MCU_ACTION_RESULT',
        id: msg.id,
        componentId: msg.componentId,
        assembleResult: out.assembleResult,
        snapshot: out.snapshot,
        solverResult: out.solverResult,
      } satisfies SolverWorkerResponse);
      return;
    }

    if (msg.type === 'MCU_STEP_INSTRUCTION') {
      if (!transientState) {
        transientState = createInitialTransientState(msg.schematic);
      }
      const out = stepMcuInstructionOnce(msg.schematic, transientState, msg.componentId);
      self.postMessage({
        type: 'MCU_ACTION_RESULT',
        id: msg.id,
        componentId: msg.componentId,
        snapshot: out.snapshot,
        solverResult: out.solverResult,
      } satisfies SolverWorkerResponse);
      return;
    }

    if (msg.type === 'MCU_RESET_CORE') {
      if (!transientState) {
        transientState = createInitialTransientState(msg.schematic);
      }
      const out = resetMcuInState(msg.schematic, transientState, msg.componentId);
      self.postMessage({
        type: 'MCU_ACTION_RESULT',
        id: msg.id,
        componentId: msg.componentId,
        snapshot: out.snapshot,
        solverResult: out.solverResult,
      } satisfies SolverWorkerResponse);
      return;
    }

    if (msg.type === 'MCU_UART_RX') {
      if (!transientState) {
        transientState = createInitialTransientState(msg.schematic);
      }
      const snapshot = pushMcuUartRxInState(msg.schematic, transientState, msg.componentId, msg.text);
      self.postMessage({
        type: 'MCU_ACTION_RESULT',
        id: msg.id,
        componentId: msg.componentId,
        snapshot,
      } satisfies SolverWorkerResponse);
      return;
    }

    if (msg.type === 'TRANSIENT_BATCH') {
      if (!transientState) {
        transientState = createInitialTransientState(msg.schematic);
      }

      // Clone components array locally so in-batch failures immediately affect subsequent steps
      let workingSchematic: CircuitSchematic = {
        ...msg.schematic,
        components: msg.schematic.components.map((c) => ({ ...c, props: { ...c.props } })),
      };

      const startSimSec = transientState.simTimeSec;
      const targetEndSec = startSimSec + Math.max(1e-6, msg.targetSimDeltaSec);
      const startWall = performance.now();

      const tArr: number[] = [];
      const c0Arr: number[] = [];
      const c1Arr: number[] = [];
      const c2Arr: number[] = [];
      const c3Arr: number[] = [];
      const newlyFailed: { id: string; reason?: string }[] = [];
      const allEvents: SimEvent[] = [];
      let latestResult: SolverResult | null = null;

      let steps = 0;
      const MAX_STEPS_PER_BATCH = 4000;

      while (
        transientState.simTimeSec < targetEndSec - 1e-12 &&
        steps < MAX_STEPS_PER_BATCH
      ) {
        if (steps > 0 && performance.now() - startWall >= msg.maxWallMs) {
          break;
        }
        const remaining = targetEndSec - transientState.simTimeSec;
        const stepOut = stepTransient(
          workingSchematic,
          transientState,
          msg.failureMode,
          msg.probeTargets,
          remaining
        );
        latestResult = stepOut.solverResult;
        steps++;

        if (!stepOut.solverResult.ok) {
          break;
        }

        tArr.push(transientState.simTimeSec);
        c0Arr.push(stepOut.probeSamples[0]);
        c1Arr.push(stepOut.probeSamples[1]);
        c2Arr.push(stepOut.probeSamples[2]);
        c3Arr.push(stepOut.probeSamples[3]);

        if (stepOut.newEvents.length > 0) {
          allEvents.push(...stepOut.newEvents);
        }

        if (stepOut.newlyFailedIds.length > 0) {
          const failSet = new Set(stepOut.newlyFailedIds);
          for (const fid of stepOut.newlyFailedIds) {
            newlyFailed.push({
              id: fid,
              reason: transientState.thermalStates[fid]?.failureReason,
            });
          }
          workingSchematic = {
            ...workingSchematic,
            components: workingSchematic.components.map((c) =>
              failSet.has(c.id)
                ? {
                    ...c,
                    failed: true,
                    failureReason: transientState!.thermalStates[c.id]?.failureReason,
                  }
                : c
            ),
          };
        }
      }

      if (!latestResult) {
        latestResult = solveDC(
          workingSchematic,
          buildMcuOverridesFromState(workingSchematic, transientState)
        );
      }

      const times = new Float64Array(tArr);
      const ch0 = new Float64Array(c0Arr);
      const ch1 = new Float64Array(c1Arr);
      const ch2 = new Float64Array(c2Arr);
      const ch3 = new Float64Array(c3Arr);

      const response: SolverWorkerResponse = {
        type: 'TRANSIENT_BATCH_RESULT',
        id: msg.id,
        result: latestResult,
        simTimeMs: transientState.simTimeSec * 1000,
        achievedSimDeltaSec: transientState.simTimeSec - startSimSec,
        thermalStates: { ...transientState.thermalStates },
        newlyFailed,
        newEvents: allEvents,
        times,
        ch0,
        ch1,
        ch2,
        ch3,
      };

      self.postMessage(response, {
        transfer: [times.buffer, ch0.buffer, ch1.buffer, ch2.buffer, ch3.buffer],
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown solver worker error';
    const fallback: SolverResult = {
      ok: false,
      diagnostics: [
        {
          severity: 'error',
          code: 'SINGULAR_MATRIX',
          message: `Solver failed: ${message}`,
        },
      ],
      nets: [],
      pinVoltages: {},
      pinNetIds: {},
      pinNetNames: {},
      telemetry: {},
      totalSupplyCurrent: 0,
      totalPowerDissipated: 0,
      iterations: 0,
      solveTimeMs: 0,
    };
    if (msg.type === 'SOLVE_DC' || msg.type === 'TRANSIENT_RESET') {
      self.postMessage({ type: 'DC_RESULT', id: msg.id, result: fallback });
    } else if (msg.type === 'TRANSIENT_BATCH') {
      const empty = new Float64Array(0);
      self.postMessage({
        type: 'TRANSIENT_BATCH_RESULT',
        id: msg.id,
        result: fallback,
        simTimeMs: transientState ? transientState.simTimeSec * 1000 : 0,
        achievedSimDeltaSec: 0,
        thermalStates: transientState ? { ...transientState.thermalStates } : {},
        newlyFailed: [],
        newEvents: [],
        times: empty,
        ch0: new Float64Array(0),
        ch1: new Float64Array(0),
        ch2: new Float64Array(0),
        ch3: new Float64Array(0),
      });
    } else if (
      msg.type === 'MCU_LOAD_PROGRAM' ||
      msg.type === 'MCU_STEP_INSTRUCTION' ||
      msg.type === 'MCU_RESET_CORE' ||
      msg.type === 'MCU_UART_RX'
    ) {
      self.postMessage({
        type: 'MCU_ACTION_RESULT',
        componentId: msg.componentId,
        solverResult: fallback,
      });
    }
  }
};
