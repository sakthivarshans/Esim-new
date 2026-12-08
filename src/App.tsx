import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock, BottomDockTab } from './components/BottomDock';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExportTitleModal } from './components/ExportTitleModal';
import { InspectorPanel } from './components/InspectorPanel';
import { LessonPanel } from './components/LessonPanel';
import { McuReferenceModal } from './components/McuReferenceModal';
import { PartsPalette } from './components/PartsPalette';
import { CanvasOverlays, SchematicCanvas } from './components/SchematicCanvas';
import { ScopeBufferData } from './components/ScopePanel';
import { SelfTestModal } from './components/SelfTestModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TopMenuBar } from './components/TopMenuBar';
import { GUIDED_LESSONS, LessonMilestones } from './lessons/lessonsCatalog';
import { assembleMcs51 } from './cpu/mcs51Assembler';
import { assembleRv32i } from './cpu/rv32iAssembler';
import type { AssembleResult, McuArch, McuSnapshot } from './cpu/types';
import {
  blobToDataUrl,
  buildExportPngBlob,
  exportCircuitPng,
  exportCircuitSvg,
} from './export/exportImage';
import {
  DASHBOARD_WIDGET_DEFS,
  DashboardWidgetId,
} from './export/dashboardCapture';
import { exportPdfReport } from './export/exportPdfReport';
import {
  downloadProjectJson,
  exportAllMcuSourceCode,
  readAndValidateProjectFile,
} from './export/exportProject';
import { exportAllZipBundle } from './export/exportZip';
import { getPinWorldPos, solveDC } from './solver/dcSolver';
import { PARTS_BY_TYPE } from './solver/partsCatalog';
import { createBlankCircuit, createStarterCircuit, EXAMPLE_CIRCUITS } from './solver/sampleCircuits';
import { runAllSelfTests, SelfTestCaseResult } from './solver/selfTest';
import type { SolverWorkerResponse } from './solver/solverWorker';
import {
  buildMcuOverridesFromState,
  createInitialTransientState,
  loadMcuProgramInState,
  pushMcuUartRxInState,
  resetMcuInState,
  stepMcuInstructionOnce,
  stepTransient,
  TransientState,
} from './solver/transientSolver';
import type {
  CircuitSchematic,
  ComponentInstance,
  FailureModeSetting,
  PartType,
  ProbeTarget,
  ScopeChannelId,
  SimEvent,
  SimSpeedSetting,
  SolverResult,
  SymbolStandard,
  ThermalPartState,
  WireInstance,
} from './solver/types';
import {
  createComponentInstance,
  createUid,
  generateNextRef,
  pointHitsWire,
  snapToGrid,
  syncWiresToMovedComponents,
} from './state/projectModel';
import { useUndoRedo } from './state/useUndoRedo';

interface ClipboardData {
  components: ComponentInstance[];
  wires: WireInstance[];
}

const MAX_SCOPE_SAMPLES = 120_000;

function computeTopologySignature(s: CircuitSchematic): string {
  const comps = s.components
    .map((c) => `${c.id}:${c.type}:${c.x},${c.y}:${c.rotation}:${c.flipX ? 1 : 0}${c.flipY ? 1 : 0}`)
    .join('|');
  const wires = s.wires
    .map(
      (w) =>
        `${w.id}:${w.from?.componentId ?? ''}.${w.from?.pinId ?? ''}->${w.to?.componentId ?? ''}.${w.to?.pinId ?? ''}:${w.points
          .map((p) => `${p.x},${p.y}`)
          .join(';')}`
    )
    .join('|');
  return `${comps}||${wires}`;
}

export default function App() {
  const {
    state: schematic,
    set: setSchematicHistory,
    undo,
    redo,
    resetHistory,
    canUndo,
    canRedo,
  } = useUndoRedo<CircuitSchematic>(createStarterCircuit(), 50);

  const schematicRef = useRef(schematic);
  schematicRef.current = schematic;

  const [isDirty, setIsDirty] = useState(false);
  const [selectedCompIds, setSelectedCompIds] = useState<string[]>([]);
  const [selectedWireIds, setSelectedWireIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardData | null>(null);

  const [symbolStandard, setSymbolStandard] = useState<SymbolStandard>('ansi');
  const [failureMode, setFailureMode] = useState<FailureModeSetting>('realistic');
  const failureModeRef = useRef(failureMode);
  failureModeRef.current = failureMode;

  const [overlays, setOverlays] = useState<CanvasOverlays>({
    voltage: false,
    current: true,
    values: true,
    light: true,
    health: true,
  });

  const [isRunning, setIsRunning] = useState(true);
  const [simSpeed, setSimSpeed] = useState<SimSpeedSetting>(1);
  const simSpeedRef = useRef(simSpeed);
  simSpeedRef.current = simSpeed;

  const [simTimeMs, setSimTimeMs] = useState(0);
  const [speedRatio, setSpeedRatio] = useState(1);
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  const [thermalStates, setThermalStates] = useState<Record<string, ThermalPartState>>({});
  const [events, setEvents] = useState<SimEvent[]>([]);
  const [recentlyFailedIds, setRecentlyFailedIds] = useState<Set<string>>(new Set());

  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<BottomDockTab>('scope');
  const [activeMcuId, setActiveMcuId] = useState<string | null>(null);
  const [mcuFallbackSnapshots, setMcuFallbackSnapshots] = useState<Record<string, McuSnapshot>>({});
  const [mcuReferenceArch, setMcuReferenceArch] = useState<McuArch | null>(null);

  const [zoom, setZoom] = useState(1.1);
  const [pan, setPan] = useState({ x: 80, y: 60 });

  const [selfTestResults, setSelfTestResults] = useState<SelfTestCaseResult[] | null>(null);
  const [exportModalFormat, setExportModalFormat] = useState<'png' | 'svg' | 'pdf' | 'zip' | null>(null);
  const [enabledWidgets, setEnabledWidgets] = useState<DashboardWidgetId[]>(() =>
    DASHBOARD_WIDGET_DEFS.filter((w) => w.defaultEnabled).map((w) => w.id)
  );
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [lessonPanelOpen, setLessonPanelOpen] = useState(false);
  const [completedLessonStepIds, setCompletedLessonStepIds] = useState<Set<string>>(new Set());
  const [lessonMilestones, setLessonMilestones] = useState<LessonMilestones>({
    assembledMcu: false,
    steppedMcu: false,
    visitedArchitecture: false,
    toggledWidget: false,
    exportedCount: 0,
    sawOverloadOrFailure: false,
  });

  // Responsive layout state for mobile/tablet
  const [showPartsPalette, setShowPartsPalette] = useState(true);
  const [showInspector, setShowInspector] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const dcSeqRef = useRef(0);
  const batchSeqRef = useRef(0);
  const batchInFlightRef = useRef<{ id: number; wallStart: number } | null>(null);
  const lastBatchWallRef = useRef<number>(performance.now());
  const localTransientRef = useRef<TransientState | null>(null);

  const scopeBufferRef = useRef<ScopeBufferData>({
    times: [],
    ch: [[], [], [], []],
  });
  const [scopeRevision, setScopeRevision] = useState(0);

  const mcuComponents = useMemo(
    () =>
      schematic.components.filter(
        (c) => c.type === 'rv32i_mcu' || c.type === 'mcs51_mcu'
      ),
    [schematic.components]
  );

  const activeMcuComponent = useMemo(() => {
    if (selectedCompIds.length === 1) {
      const sel = mcuComponents.find((m) => m.id === selectedCompIds[0]);
      if (sel) return sel;
    }
    if (activeMcuId) {
      const found = mcuComponents.find((m) => m.id === activeMcuId);
      if (found) return found;
    }
    return mcuComponents[0] ?? null;
  }, [selectedCompIds, activeMcuId, mcuComponents]);

  const activeMcuSnapshot = activeMcuComponent
    ? solverResult?.telemetry[activeMcuComponent.id]?.mcu ??
      mcuFallbackSnapshots[activeMcuComponent.id]
    : undefined;

  // Extract active oscilloscope probe targets from wired scope_probe parts and probed wires
  const probeTargets = useMemo<ProbeTarget[]>(() => {
    const byCh = new Map<ScopeChannelId, ProbeTarget>();
    for (const c of schematic.components) {
      if (c.type !== 'scope_probe') continue;
      const ch = Number(c.props.channel ?? 1) as ScopeChannelId;
      if (ch >= 1 && ch <= 4) {
        const netName = solverResult?.pinNetNames[`${c.id}.in`];
        byCh.set(ch, {
          channel: ch,
          componentId: c.id,
          pinId: 'in',
          label: netName ? `${c.ref} (${netName})` : c.ref,
        });
      }
    }
    for (const w of schematic.wires) {
      if (!w.probeChannel) continue;
      let netName = '';
      if (solverResult) {
        if (w.from) netName = solverResult.pinNetNames[`${w.from.componentId}.${w.from.pinId}`] ?? '';
        else if (w.to) netName = solverResult.pinNetNames[`${w.to.componentId}.${w.to.pinId}`] ?? '';
        else {
          for (const c of schematic.components) {
            const def = PARTS_BY_TYPE[c.type];
            for (const p of def.pins) {
              if (pointHitsWire(getPinWorldPos(c, p), w, 2)) {
                netName = solverResult.pinNetNames[`${c.id}.${p.id}`] ?? '';
                break;
              }
            }
            if (netName) break;
          }
        }
      }
      byCh.set(w.probeChannel, {
        channel: w.probeChannel,
        wireId: w.id,
        label: netName || 'Wire',
      });
    }
    return Array.from(byCh.values());
  }, [schematic.components, schematic.wires, solverResult]);

  const probeTargetsRef = useRef(probeTargets);
  probeTargetsRef.current = probeTargets;

  const clearScopeBuffer = useCallback(() => {
    scopeBufferRef.current = { times: [], ch: [[], [], [], []] };
    setScopeRevision((r) => r + 1);
  }, []);

  const appendScopeSamples = useCallback(
    (
      times: ArrayLike<number>,
      c0: ArrayLike<number>,
      c1: ArrayLike<number>,
      c2: ArrayLike<number>,
      c3: ArrayLike<number>
    ) => {
      if (times.length === 0) return;
      const buf = scopeBufferRef.current;
      for (let i = 0; i < times.length; i++) {
        buf.times.push(times[i]);
        buf.ch[0].push(c0[i]);
        buf.ch[1].push(c1[i]);
        buf.ch[2].push(c2[i]);
        buf.ch[3].push(c3[i]);
      }
      if (buf.times.length > MAX_SCOPE_SAMPLES) {
        const drop = buf.times.length - MAX_SCOPE_SAMPLES;
        buf.times.splice(0, drop);
        buf.ch[0].splice(0, drop);
        buf.ch[1].splice(0, drop);
        buf.ch[2].splice(0, drop);
        buf.ch[3].splice(0, drop);
      }
      setScopeRevision((r) => r + 1);
    },
    []
  );

  const applyFailuresAndEvents = useCallback(
    (newlyFailed: { id: string; reason?: string }[], newEvents: SimEvent[]) => {
      if (newEvents.length > 0) {
        setEvents((prev) => [...newEvents.slice().reverse(), ...prev].slice(0, 300));
      }
      if (newlyFailed.length > 0) {
        setLessonMilestones((m) => (m.sawOverloadOrFailure ? m : { ...m, sawOverloadOrFailure: true }));
        const failSet = new Set(newlyFailed.map((f) => f.id));
        const reasonMap = new Map(newlyFailed.map((f) => [f.id, f.reason]));
        setRecentlyFailedIds((prev) => {
          const next = new Set(prev);
          for (const f of newlyFailed) next.add(f.id);
          return next;
        });
        setTimeout(() => {
          setRecentlyFailedIds((prev) => {
            const next = new Set(prev);
            for (const f of newlyFailed) next.delete(f.id);
            return next;
          });
        }, 1100);

        setSchematicHistory(
          (prev) => ({
            ...prev,
            components: prev.components.map((c) =>
              failSet.has(c.id)
                ? {
                    ...c,
                    failed: true,
                    failureReason: reasonMap.get(c.id) ?? c.failureReason,
                  }
                : c
            ),
          }),
          false
        );
      }
    },
    [setSchematicHistory]
  );

  // Initialize solver Web Worker
  useEffect(() => {
    try {
      const worker = new Worker(new URL('./solver/solverWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (e: MessageEvent<SolverWorkerResponse>) => {
        const msg = e.data;
        if (msg.type === 'DC_RESULT') {
          if (msg.id === dcSeqRef.current) {
            setSolverResult(msg.result);
          }
          return;
        }
        if (msg.type === 'MCU_ACTION_RESULT') {
          const snap = msg.snapshot;
          if (snap) {
            setMcuFallbackSnapshots((prev) => ({ ...prev, [msg.componentId]: snap }));
          }
          if (msg.solverResult) {
            setSolverResult(msg.solverResult);
          } else if (snap) {
            setSolverResult((prev) => {
              if (!prev) return prev;
              const prevTel = prev.telemetry[msg.componentId];
              if (!prevTel) return prev;
              return {
                ...prev,
                telemetry: {
                  ...prev.telemetry,
                  [msg.componentId]: { ...prevTel, mcu: snap },
                },
              };
            });
          }
          return;
        }
        if (msg.type === 'TRANSIENT_BATCH_RESULT') {
          const inflight = batchInFlightRef.current;
          if (inflight && inflight.id === msg.id) {
            batchInFlightRef.current = null;
          }
          setSolverResult(msg.result);
          setSimTimeMs(msg.simTimeMs);
          setThermalStates(msg.thermalStates);
          appendScopeSamples(msg.times, msg.ch0, msg.ch1, msg.ch2, msg.ch3);
          applyFailuresAndEvents(msg.newlyFailed, msg.newEvents);

          const wallElapsedSec = Math.max(
            0.005,
            (performance.now() - (inflight?.wallStart ?? lastBatchWallRef.current)) / 1000
          );
          const instantRatio = msg.achievedSimDeltaSec / wallElapsedSec;
          setSpeedRatio((prev) => prev * 0.65 + instantRatio * 0.35);
        }
      };
      worker.onerror = (err: ErrorEvent) => {
        batchInFlightRef.current = null;
        setIsRunning(false);
        setActionError(
          `Simulation worker encountered an error (${err.message || 'unknown error'}). Switched to local solver.`
        );
        try {
          worker.terminate();
        } catch {
          // Ignore terminate error
        }
        workerRef.current = null;
      };
      worker.onmessageerror = () => {
        batchInFlightRef.current = null;
        setIsRunning(false);
        setActionError('Simulation worker message serialization failed. Switched to local solver.');
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
      return undefined;
    }
  }, [appendScopeSamples, applyFailuresAndEvents]);

  // Reset transient state only when wiring/component topology changes
  const topoSig = useMemo(() => computeTopologySignature(schematic), [schematic]);
  const prevTopoSigRef = useRef<string>('');

  useEffect(() => {
    const topoChanged = prevTopoSigRef.current !== topoSig;
    prevTopoSigRef.current = topoSig;

    const reqId = ++dcSeqRef.current;
    if (topoChanged) {
      batchInFlightRef.current = null;
      clearScopeBuffer();
      setSimTimeMs(0);
      setThermalStates({});
      setMcuFallbackSnapshots({});
      if (workerRef.current) {
        workerRef.current.postMessage({ type: 'TRANSIENT_RESET', id: reqId, schematic });
      } else {
        const st = createInitialTransientState(schematic);
        localTransientRef.current = st;
        setSolverResult(solveDC(schematic, buildMcuOverridesFromState(schematic, st)));
      }
    } else if (!isRunning) {
      // Re-solve DC immediately when paused & editing values
      if (workerRef.current) {
        workerRef.current.postMessage({ type: 'SOLVE_DC', id: reqId, schematic });
      } else {
        const ov = localTransientRef.current
          ? buildMcuOverridesFromState(schematic, localTransientRef.current)
          : undefined;
        setSolverResult(solveDC(schematic, ov));
      }
    }
  }, [schematic, topoSig, isRunning, clearScopeBuffer]);

  // Helper to advance a fixed transient delta (used by Step and fallback mode)
  const stepTransientOnce = useCallback(
    (targetDeltaSec: number) => {
      if (workerRef.current) {
        const id = ++batchSeqRef.current;
        batchInFlightRef.current = { id, wallStart: performance.now() };
        workerRef.current.postMessage({
          type: 'TRANSIENT_BATCH',
          id,
          schematic: schematicRef.current,
          targetSimDeltaSec: targetDeltaSec,
          maxWallMs: 22,
          failureMode: failureModeRef.current,
          probeTargets: probeTargetsRef.current,
        });
        return;
      }

      // Synchronous fallback if Worker is unavailable
      if (!localTransientRef.current) {
        localTransientRef.current = createInitialTransientState(schematicRef.current);
      }
      const st = localTransientRef.current;
      const targetEnd = st.simTimeSec + targetDeltaSec;
      const tArr: number[] = [];
      const c0: number[] = [];
      const c1: number[] = [];
      const c2: number[] = [];
      const c3: number[] = [];
      const newlyFailed: { id: string; reason?: string }[] = [];
      const allEvents: SimEvent[] = [];
      let lastRes: SolverResult | null = null;
      let working = schematicRef.current;

      for (let i = 0; i < 600 && st.simTimeSec < targetEnd - 1e-12; i++) {
        const out = stepTransient(
          working,
          st,
          failureModeRef.current,
          probeTargetsRef.current,
          targetEnd - st.simTimeSec
        );
        lastRes = out.solverResult;
        if (!out.solverResult.ok) break;
        tArr.push(st.simTimeSec);
        c0.push(out.probeSamples[0]);
        c1.push(out.probeSamples[1]);
        c2.push(out.probeSamples[2]);
        c3.push(out.probeSamples[3]);
        allEvents.push(...out.newEvents);
        if (out.newlyFailedIds.length > 0) {
          for (const fid of out.newlyFailedIds) {
            newlyFailed.push({ id: fid, reason: st.thermalStates[fid]?.failureReason });
          }
          const fset = new Set(out.newlyFailedIds);
          working = {
            ...working,
            components: working.components.map((c) => (fset.has(c.id) ? { ...c, failed: true } : c)),
          };
        }
      }
      if (lastRes) setSolverResult(lastRes);
      setSimTimeMs(st.simTimeSec * 1000);
      setThermalStates({ ...st.thermalStates });
      appendScopeSamples(tArr, c0, c1, c2, c3);
      applyFailuresAndEvents(newlyFailed, allEvents);
    },
    [appendScopeSamples, applyFailuresAndEvents]
  );

  // Continuous ~30 Hz transient Web Worker batch scheduler when running
  useEffect(() => {
    if (!isRunning || solverResult?.ok === false) {
      setSpeedRatio(0);
      return;
    }

    lastBatchWallRef.current = performance.now();
    const timer = window.setInterval(() => {
      if (batchInFlightRef.current) return;
      const now = performance.now();
      const wallDeltaSec = Math.min(0.05, Math.max(0.01, (now - lastBatchWallRef.current) / 1000));
      lastBatchWallRef.current = now;

      const spd = simSpeedRef.current;
      // At Max, ask for up to 100ms of sim time per 33ms wall frame (clamped by worker maxWallMs=20ms)
      const targetSimDeltaSec =
        spd === 'max' ? 0.1 : wallDeltaSec * Number(spd);

      stepTransientOnce(targetSimDeltaSec);
    }, 33);

    return () => window.clearInterval(timer);
  }, [isRunning, solverResult?.ok, stepTransientOnce]);

  // Unsaved work warning on tab close
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const commitSchematic = useCallback(
    (next: CircuitSchematic, recordHistory = true) => {
      setSchematicHistory(next, recordHistory);
      setIsDirty(true);
    },
    [setSchematicHistory]
  );

  const handleTransientPropChange = useCallback(
    (compId: string, key: string, value: number | boolean | string) => {
      commitSchematic(
        {
          ...schematicRef.current,
          components: schematicRef.current.components.map((c) =>
            c.id === compId ? { ...c, props: { ...c.props, [key]: value } } : c
          ),
        },
        key !== 'wiper' &&
          key !== 'program' &&
          !(key === 'closed' && schematicRef.current.components.find((c) => c.id === compId)?.type === 'push_button')
      );
    },
    [commitSchematic]
  );

  const handleAssembleMcu = useCallback(
    (compId: string, program: string): AssembleResult => {
      const comp = schematicRef.current.components.find((c) => c.id === compId);
      const res = comp?.type === 'mcs51_mcu' ? assembleMcs51(program) : assembleRv32i(program);
      const nextSch: CircuitSchematic = {
        ...schematicRef.current,
        components: schematicRef.current.components.map((c) =>
          c.id === compId ? { ...c, props: { ...c.props, program } } : c
        ),
      };
      commitSchematic(nextSch, false);
      const reqId = ++dcSeqRef.current;
      if (workerRef.current) {
        workerRef.current.postMessage({
          type: 'MCU_LOAD_PROGRAM',
          id: reqId,
          schematic: nextSch,
          componentId: compId,
          program,
        });
      } else {
        if (!localTransientRef.current) {
          localTransientRef.current = createInitialTransientState(nextSch);
        }
        const out = loadMcuProgramInState(nextSch, localTransientRef.current, compId, program);
        if (out.snapshot) {
          setMcuFallbackSnapshots((prev) => ({ ...prev, [compId]: out.snapshot! }));
        }
        setSolverResult(out.solverResult);
      }
      setLessonMilestones((m) => (m.assembledMcu ? m : { ...m, assembledMcu: true }));
      return res;
    },
    [commitSchematic]
  );

  const handleStepMcuInstruction = useCallback((compId: string) => {
    setIsRunning(false);
    setLessonMilestones((m) => (m.steppedMcu ? m : { ...m, steppedMcu: true }));
    const reqId = ++dcSeqRef.current;
    if (workerRef.current) {
      workerRef.current.postMessage({
        type: 'MCU_STEP_INSTRUCTION',
        id: reqId,
        schematic: schematicRef.current,
        componentId: compId,
      });
    } else {
      if (!localTransientRef.current) {
        localTransientRef.current = createInitialTransientState(schematicRef.current);
      }
      const out = stepMcuInstructionOnce(schematicRef.current, localTransientRef.current, compId);
      if (out.snapshot) {
        setMcuFallbackSnapshots((prev) => ({ ...prev, [compId]: out.snapshot! }));
      }
      setSolverResult(out.solverResult);
    }
  }, []);

  const handleResetMcu = useCallback((compId: string) => {
    const reqId = ++dcSeqRef.current;
    if (workerRef.current) {
      workerRef.current.postMessage({
        type: 'MCU_RESET_CORE',
        id: reqId,
        schematic: schematicRef.current,
        componentId: compId,
      });
    } else {
      if (!localTransientRef.current) {
        localTransientRef.current = createInitialTransientState(schematicRef.current);
      }
      const out = resetMcuInState(schematicRef.current, localTransientRef.current, compId);
      if (out.snapshot) {
        setMcuFallbackSnapshots((prev) => ({ ...prev, [compId]: out.snapshot! }));
      }
      setSolverResult(out.solverResult);
    }
  }, []);

  const handleSendUartRx = useCallback((compId: string, text: string) => {
    const reqId = ++dcSeqRef.current;
    if (workerRef.current) {
      workerRef.current.postMessage({
        type: 'MCU_UART_RX',
        id: reqId,
        schematic: schematicRef.current,
        componentId: compId,
        text,
      });
    } else {
      if (!localTransientRef.current) {
        localTransientRef.current = createInitialTransientState(schematicRef.current);
      }
      const snap = pushMcuUartRxInState(schematicRef.current, localTransientRef.current, compId, text);
      if (snap) {
        setMcuFallbackSnapshots((prev) => ({ ...prev, [compId]: snap }));
        setSolverResult((prev) => {
          if (!prev) return prev;
          const prevTel = prev.telemetry[compId];
          if (!prevTel) return prev;
          return {
            ...prev,
            telemetry: { ...prev.telemetry, [compId]: { ...prevTel, mcu: snap } },
          };
        });
      }
    }
  }, []);

  const handleSetWireProbe = useCallback(
    (wireId: string, channel?: ScopeChannelId) => {
      const nextWires = schematicRef.current.wires.map((w) => {
        if (w.id === wireId) return { ...w, probeChannel: channel };
        // Ensure a channel is uniquely assigned to at most one wire
        if (channel !== undefined && w.probeChannel === channel) {
          return { ...w, probeChannel: undefined };
        }
        return w;
      });
      commitSchematic({ ...schematicRef.current, wires: nextWires }, true);
      if (channel !== undefined) {
        setDockOpen(true);
        setDockTab('scope');
      }
    },
    [commitSchematic]
  );

  const handleReplaceFailedPart = useCallback(
    (compId: string) => {
      setThermalStates((prev) => {
        const next = { ...prev };
        delete next[compId];
        return next;
      });
      const comp = schematicRef.current.components.find((c) => c.id === compId);
      commitSchematic(
        {
          ...schematicRef.current,
          components: schematicRef.current.components.map((c) =>
            c.id === compId ? { ...c, failed: false, failureReason: undefined } : c
          ),
        },
        true
      );
      if (comp) {
        setEvents((prev) => [
          {
            id: createUid('evt'),
            simTimeMs,
            severity: 'info',
            componentId: comp.id,
            componentRef: comp.ref,
            message: `${comp.ref} replaced with a fresh component.`,
          },
          ...prev,
        ]);
      }
    },
    [commitSchematic, simTimeMs]
  );

  const handleResetFailures = useCallback(() => {
    setThermalStates({});
    setRecentlyFailedIds(new Set());
    const nextSch: CircuitSchematic = {
      ...schematicRef.current,
      components: schematicRef.current.components.map((c) => ({
        ...c,
        failed: false,
        failureReason: undefined,
      })),
    };
    commitSchematic(nextSch, true);
  }, [commitSchematic]);

  const handleResetSim = useCallback(() => {
    const nextSch: CircuitSchematic = {
      ...schematicRef.current,
      components: schematicRef.current.components.map((c) => ({
        ...c,
        failed: false,
        failureReason: undefined,
      })),
    };
    setThermalStates({});
    setRecentlyFailedIds(new Set());
    setMcuFallbackSnapshots({});
    setEvents([]);
    setSimTimeMs(0);
    clearScopeBuffer();
    batchInFlightRef.current = null;
    const reqId = ++dcSeqRef.current;
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'TRANSIENT_RESET', id: reqId, schematic: nextSch });
    } else {
      const st = createInitialTransientState(nextSch);
      localTransientRef.current = st;
      setSolverResult(solveDC(nextSch, buildMcuOverridesFromState(nextSch, st)));
    }
    commitSchematic(nextSch, true);
  }, [commitSchematic, clearScopeBuffer]);

  const handleRotateSelected = useCallback(() => {
    if (selectedCompIds.length === 0) return;
    const selSet = new Set(selectedCompIds);
    const nextComps = schematicRef.current.components.map((c) => {
      if (!selSet.has(c.id)) return c;
      const nextRot = ((c.rotation + 90) % 360) as 0 | 90 | 180 | 270;
      return { ...c, rotation: nextRot };
    });
    const nextWires = syncWiresToMovedComponents(schematicRef.current.wires, nextComps, selSet);
    commitSchematic({ ...schematicRef.current, components: nextComps, wires: nextWires }, true);
  }, [selectedCompIds, commitSchematic]);

  const handleFlipSelected = useCallback(
    (axis: 'x' | 'y') => {
      if (selectedCompIds.length === 0) return;
      const selSet = new Set(selectedCompIds);
      const nextComps = schematicRef.current.components.map((c) => {
        if (!selSet.has(c.id)) return c;
        return axis === 'x' ? { ...c, flipX: !c.flipX } : { ...c, flipY: !c.flipY };
      });
      const nextWires = syncWiresToMovedComponents(schematicRef.current.wires, nextComps, selSet);
      commitSchematic({ ...schematicRef.current, components: nextComps, wires: nextWires }, true);
    },
    [selectedCompIds, commitSchematic]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedCompIds.length === 0 && selectedWireIds.length === 0) return;
    const compSet = new Set(selectedCompIds);
    const wireSet = new Set(selectedWireIds);
    const nextComps = schematicRef.current.components.filter((c) => !compSet.has(c.id));
    const nextWires = schematicRef.current.wires.filter((w) => {
      if (wireSet.has(w.id)) return false;
      if (w.from && compSet.has(w.from.componentId)) return false;
      if (w.to && compSet.has(w.to.componentId)) return false;
      return true;
    });
    commitSchematic({ ...schematicRef.current, components: nextComps, wires: nextWires }, true);
    setSelectedCompIds([]);
    setSelectedWireIds([]);
  }, [selectedCompIds, selectedWireIds, commitSchematic]);

  const handleCopy = useCallback(() => {
    if (selectedCompIds.length === 0) return;
    const compSet = new Set(selectedCompIds);
    const comps = schematicRef.current.components
      .filter((c) => compSet.has(c.id))
      .map((c) => ({ ...c, props: { ...c.props } }));
    const wires = schematicRef.current.wires
      .filter(
        (w) =>
          w.from &&
          w.to &&
          compSet.has(w.from.componentId) &&
          compSet.has(w.to.componentId)
      )
      .map((w) => ({ ...w, points: w.points.map((p) => ({ ...p })) }));
    setClipboard({ components: comps, wires });
  }, [selectedCompIds]);

  const handleCut = useCallback(() => {
    handleCopy();
    handleDeleteSelected();
  }, [handleCopy, handleDeleteSelected]);

  const handlePaste = useCallback(() => {
    if (!clipboard || clipboard.components.length === 0) return;
    const existing = [...schematicRef.current.components];
    const idMap = new Map<string, string>();
    const newComps: ComponentInstance[] = [];

    for (const src of clipboard.components) {
      const newId = createUid('c');
      idMap.set(src.id, newId);
      const newRef = generateNextRef(src.type, [...existing, ...newComps]);
      newComps.push({
        ...src,
        id: newId,
        ref: newRef,
        x: snapToGrid(src.x + 30),
        y: snapToGrid(src.y + 30),
        props: { ...src.props },
        failed: false,
        failureReason: undefined,
      });
    }

    const newWires: WireInstance[] = clipboard.wires.map((w) => ({
      id: createUid('w'),
      points: w.points.map((p) => ({ x: snapToGrid(p.x + 30), y: snapToGrid(p.y + 30) })),
      from: w.from ? { componentId: idMap.get(w.from.componentId) ?? w.from.componentId, pinId: w.from.pinId } : undefined,
      to: w.to ? { componentId: idMap.get(w.to.componentId) ?? w.to.componentId, pinId: w.to.pinId } : undefined,
    }));

    commitSchematic(
      {
        ...schematicRef.current,
        components: [...existing, ...newComps],
        wires: [...schematicRef.current.wires, ...newWires],
      },
      true
    );
    setSelectedCompIds(newComps.map((c) => c.id));
    setSelectedWireIds(newWires.map((w) => w.id));
  }, [clipboard, commitSchematic]);

  const handleZoomFit = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (schematicRef.current.components.length === 0) {
      setZoom(1);
      setPan({ x: rect.width / 2 - 200, y: rect.height / 2 - 150 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of schematicRef.current.components) {
      minX = Math.min(minX, c.x - 60);
      maxX = Math.max(maxX, c.x + 60);
      minY = Math.min(minY, c.y - 60);
      maxY = Math.max(maxY, c.y + 60);
    }
    const cw = Math.max(120, maxX - minX);
    const ch = Math.max(120, maxY - minY);
    const pad = 70;
    const fitZoom = Math.min(2.0, Math.max(0.4, Math.min((rect.width - pad * 2) / cw, (rect.height - pad * 2) / ch)));
    setZoom(fitZoom);
    setPan({
      x: rect.width / 2 - ((minX + maxX) / 2) * fitZoom,
      y: rect.height / 2 - ((minY + maxY) / 2) * fitZoom,
    });
  }, []);

  const handleAddPartAtCenter = useCallback(
    (type: PartType) => {
      const rect = svgRef.current?.getBoundingClientRect();
      const cx = rect ? (rect.width / 2 - pan.x) / zoom : 300;
      const cy = rect ? (rect.height / 2 - pan.y) / zoom : 200;
      const comp = createComponentInstance(type, cx, cy, schematicRef.current.components);
      commitSchematic(
        {
          ...schematicRef.current,
          components: [...schematicRef.current.components, comp],
        },
        true
      );
      setSelectedCompIds([comp.id]);
      setSelectedWireIds([]);
      if (type === 'rv32i_mcu' || type === 'mcs51_mcu') {
        setActiveMcuId(comp.id);
      }
    },
    [pan, zoom, commitSchematic]
  );

  const handleNewProject = useCallback(() => {
    if (isDirty && !window.confirm('Discard unsaved circuit changes and start a new schematic?')) {
      return;
    }
    resetHistory(createBlankCircuit());
    setSelectedCompIds([]);
    setSelectedWireIds([]);
    setActiveMcuId(null);
    setMcuFallbackSnapshots({});
    setThermalStates({});
    setEvents([]);
    setSimTimeMs(0);
    clearScopeBuffer();
    setIsDirty(false);
  }, [isDirty, resetHistory, clearScopeBuffer]);

  const handleLoadExample = useCallback(
    (exampleId: string) => {
      const ex = EXAMPLE_CIRCUITS.find((item) => item.id === exampleId);
      if (!ex) return;
      if (isDirty && !window.confirm(`Discard unsaved changes and load "${ex.name}"?`)) {
        return;
      }
      const nextSch = ex.create();
      resetHistory(nextSch);
      const firstMcu = nextSch.components.find((c) => c.type === 'rv32i_mcu' || c.type === 'mcs51_mcu');
      setActiveMcuId(firstMcu?.id ?? null);
      setMcuFallbackSnapshots({});
      setSelectedCompIds(firstMcu ? [firstMcu.id] : []);
      setSelectedWireIds([]);
      setThermalStates({});
      setRecentlyFailedIds(new Set());
      setEvents([]);
      setSimTimeMs(0);
      clearScopeBuffer();
      setIsDirty(false);
      setIsRunning(true);
      if (exampleId === 'rc_filter' || exampleId === 'half_wave_rectifier') {
        setDockOpen(true);
        setDockTab('scope');
      } else if (firstMcu) {
        setDockOpen(true);
        setDockTab(exampleId.includes('pwm_fade') ? 'scope' : 'code');
      }
      setTimeout(handleZoomFit, 30);
    },
    [isDirty, resetHistory, clearScopeBuffer, handleZoomFit]
  );

  const handleSaveJson = useCallback(() => {
    try {
      downloadProjectJson(schematicRef.current);
      setActionError(null);
      setIsDirty(false);
      setLessonMilestones((m) => ({ ...m, exportedCount: m.exportedCount + 1 }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save project JSON.');
    }
  }, []);

  const handleStartLesson = useCallback(
    (lessonId: string) => {
      const lesson = GUIDED_LESSONS.find((l) => l.id === lessonId);
      if (!lesson) return;
      if (isDirty && !window.confirm(`Discard unsaved changes and start Lesson ${lesson.number}: "${lesson.title}"?`)) {
        return;
      }
      const nextSch = lesson.createCircuit();
      resetHistory(nextSch);
      const firstMcu = nextSch.components.find((c) => c.type === 'rv32i_mcu' || c.type === 'mcs51_mcu');
      setActiveMcuId(firstMcu?.id ?? null);
      setMcuFallbackSnapshots({});
      setSelectedCompIds(firstMcu ? [firstMcu.id] : []);
      setSelectedWireIds([]);
      setThermalStates({});
      setRecentlyFailedIds(new Set());
      setEvents([]);
      setSimTimeMs(0);
      clearScopeBuffer();
      setIsDirty(false);
      setIsRunning(true);
      setActiveLessonId(lesson.id);
      setLessonPanelOpen(true);
      setCompletedLessonStepIds(new Set());
      setLessonMilestones({
        assembledMcu: false,
        steppedMcu: false,
        visitedArchitecture: lesson.defaultDockTab === 'architecture',
        toggledWidget: false,
        exportedCount: 0,
        sawOverloadOrFailure: false,
      });
      if (lesson.defaultDockTab) {
        setDockOpen(true);
        setDockTab(lesson.defaultDockTab);
      }
      setTimeout(handleZoomFit, 30);
    },
    [isDirty, resetHistory, clearScopeBuffer, handleZoomFit]
  );

  const activeLesson = useMemo(
    () => GUIDED_LESSONS.find((l) => l.id === activeLessonId) ?? null,
    [activeLessonId]
  );

  // Detect overload telemetry so lesson checks catch overload transitions even before failure completes
  useEffect(() => {
    if (!solverResult) return;
    const anyOver = Object.values(solverResult.telemetry).some(
      (t) => t.operatingState === 'OVERLOADED' || t.operatingState === 'FAILED'
    );
    if (anyOver) {
      setLessonMilestones((m) => (m.sawOverloadOrFailure ? m : { ...m, sawOverloadOrFailure: true }));
    }
  }, [solverResult]);

  // Evaluate active lesson step checks and latch completed IDs green
  useEffect(() => {
    if (!activeLesson) return;
    const ctx = {
      schematic,
      solverResult,
      thermalStates,
      events,
      overlays,
      dockOpen,
      dockTab,
      selectedCompIds,
      probeTargets,
      scopeSampleCount: scopeBufferRef.current.times.length,
      activeMcuSnapshot,
      milestones: lessonMilestones,
    };
    const newlyDone: string[] = [];
    for (const step of activeLesson.steps) {
      if (!completedLessonStepIds.has(step.id)) {
        try {
          if (step.check(ctx)) newlyDone.push(step.id);
        } catch {
          // Guard against malformed check expressions
        }
      }
    }
    if (newlyDone.length > 0) {
      setCompletedLessonStepIds((prev) => {
        const next = new Set(prev);
        for (const id of newlyDone) next.add(id);
        return next;
      });
    }
  }, [
    activeLesson,
    schematic,
    solverResult,
    thermalStates,
    events,
    overlays,
    dockOpen,
    dockTab,
    selectedCompIds,
    probeTargets,
    scopeRevision,
    activeMcuSnapshot,
    lessonMilestones,
    completedLessonStepIds,
  ]);

  const handleOpenFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await readAndValidateProjectFile(file);
    if (!res.ok) {
      setFileError(res.error);
      return;
    }
    setFileError(null);
    resetHistory(res.schematic);
    setSelectedCompIds([]);
    setSelectedWireIds([]);
    setThermalStates({});
    setEvents([]);
    setSimTimeMs(0);
    clearScopeBuffer();
    setIsDirty(false);
    setTimeout(handleZoomFit, 30);
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveJson();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewProject();
        return;
      }

      if (isInput) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleCut();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePaste();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedCompIds(schematicRef.current.components.map((c) => c.id));
        setSelectedWireIds(schematicRef.current.wires.map((w) => w.id));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleRotateSelected();
      } else if (e.key.toLowerCase() === 'x' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleFlipSelected('x');
      } else if (e.key.toLowerCase() === 'y' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleFlipSelected('y');
      } else if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleZoomFit();
      } else if (e.key === '=' || e.key === '+') {
        setZoom((z) => Math.min(3.0, z * 1.15));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(0.35, z * 0.87));
      } else if (e.key === 'F5') {
        e.preventDefault();
        setIsRunning((r) => !r);
      } else if (e.key === 'F10') {
        e.preventDefault();
        setIsRunning(false);
        stepTransientOnce(0.001);
      } else if (e.key === 'F6') {
        e.preventDefault();
        handleResetSim();
      } else if (e.key === '?') {
        setShortcutsOpen((s) => !s);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    handleCopy,
    handleCut,
    handlePaste,
    handleDeleteSelected,
    handleRotateSelected,
    handleFlipSelected,
    handleZoomFit,
    handleSaveJson,
    handleNewProject,
    handleResetSim,
    stepTransientOnce,
  ]);

  const hasFailedParts = schematic.components.some((c) => c.failed);

  return (
    <ErrorBoundary
      getSchematic={() => schematicRef.current}
      onResetStarter={() => {
        resetHistory(createStarterCircuit());
        setSelectedCompIds([]);
        setSelectedWireIds([]);
        setEvents([]);
        setThermalStates({});
        clearScopeBuffer();
        setIsDirty(false);
      }}
    >
      {/* Hidden file picker for Open Project */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleOpenFileChange}
        className="hidden"
      />

      {/* Responsive Workspace - Works on all screen sizes */}
      <div className="h-screen w-screen flex flex-col gap-3 overflow-hidden bg-[#F6F5FB] p-2 sm:p-3">
        <TopMenuBar
          projectName={schematic.name}
          isDirty={isDirty}
          canUndo={canUndo}
          canRedo={canRedo}
          isRunning={isRunning}
          simTimeMs={simTimeMs}
          simSpeed={simSpeed}
          speedRatio={speedRatio}
          zoom={zoom}
          symbolStandard={symbolStandard}
          failureMode={failureMode}
          overlays={overlays}
          eventsOpen={dockOpen}
          hasSelection={selectedCompIds.length > 0 || selectedWireIds.length > 0}
          hasClipboard={Boolean(clipboard && clipboard.components.length > 0)}
          hasFailedParts={hasFailedParts}
          hasMcu={mcuComponents.length > 0}
          activeLessonId={activeLessonId}
          lessonPanelOpen={lessonPanelOpen}
          onNewProject={handleNewProject}
          onOpenProject={() => fileInputRef.current?.click()}
          onExportPng={() => setExportModalFormat('png')}
          onExportSvg={() => setExportModalFormat('svg')}
          onExportJson={handleSaveJson}
          onExportSourceCode={() => {
            try {
              exportAllMcuSourceCode(schematicRef.current);
              setActionError(null);
              setLessonMilestones((m) => ({ ...m, exportedCount: m.exportedCount + 1 }));
            } catch (err) {
              setActionError(err instanceof Error ? err.message : 'Failed to export MCU source code.');
            }
          }}
          onExportPdf={() => setExportModalFormat('pdf')}
          onExportZip={() => setExportModalFormat('zip')}
          onUndo={undo}
          onRedo={redo}
          onCut={handleCut}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onSelectAll={() => {
            setSelectedCompIds(schematic.components.map((c) => c.id));
            setSelectedWireIds(schematic.wires.map((w) => w.id));
          }}
          onDelete={handleDeleteSelected}
          onRotate={handleRotateSelected}
          onFlipX={() => handleFlipSelected('x')}
          onFlipY={() => handleFlipSelected('y')}
          onToggleOverlay={(key) =>
            setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
          }
          onChangeSymbolStandard={setSymbolStandard}
          onToggleEventsDock={() => setDockOpen((o) => !o)}
          onToggleRun={() => setIsRunning((r) => !r)}
          onStep={() => {
            setIsRunning(false);
            stepTransientOnce(0.001);
          }}
          onResetSim={handleResetSim}
          onResetFailures={handleResetFailures}
          onChangeFailureMode={setFailureMode}
          onChangeSimSpeed={setSimSpeed}
          onZoomIn={() => setZoom((z) => Math.min(3.0, z * 1.15))}
          onZoomOut={() => setZoom((z) => Math.max(0.35, z * 0.87))}
          onZoomFit={handleZoomFit}
          onAddPartAtCenter={handleAddPartAtCenter}
          onStartLesson={handleStartLesson}
          onToggleLessonPanel={() => setLessonPanelOpen((o) => !o)}
          onLoadExample={handleLoadExample}
          onRunSelfTest={() => setSelfTestResults(runAllSelfTests())}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />

        {/* File open validation error banner */}
        {fileError && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-[#E5484D]/40 bg-[#FDF2F2] px-4 py-2 text-[12px] text-[#1B1530]"
          >
            <div>
              <span className="mr-2 font-semibold uppercase tracking-wider text-[#E5484D]">
                Could not open project
              </span>
              <span>{fileError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFileError(null)}
              className="rounded-md px-2 py-0.5 text-[11px] font-medium text-[#6E6A85] hover:bg-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Action / export / solver worker error banner */}
        {actionError && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-[#E5484D]/40 bg-[#FDF2F2] px-4 py-2 text-[12px] text-[#1B1530]"
          >
            <div>
              <span className="mr-2 font-semibold uppercase tracking-wider text-[#E5484D]">
                Operation Error
              </span>
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="rounded-md px-2 py-0.5 text-[11px] font-medium text-[#6E6A85] hover:bg-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Three-column body + bottom dock - Responsive layout */}
        <div className="flex min-h-0 flex-1 gap-2 sm:gap-3 overflow-hidden">
          {/* Parts Palette - Hidden on mobile, visible on tablet+ */}
          <div className="hidden sm:flex flex-col shrink-0 w-[240px]">
            <PartsPalette
              symbolStandard={symbolStandard}
              searchInputRef={searchInputRef}
              onPlacePartAtCenter={handleAddPartAtCenter}
            />
          </div>

          {/* Mobile Parts Palette Toggle Button */}
          <div className="sm:hidden flex flex-col items-center justify-center shrink-0 w-10">
            <button
              type="button"
              onClick={() => setShowPartsPalette(!showPartsPalette)}
              className="rounded-lg border border-[#E4E0F0] bg-white p-2 text-[#6C3BE8] hover:bg-[#EFEAFD] transition-colors"
              title="Toggle Parts Palette"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 5h8v8H3V5zm10 0h8v8h-8V5zM3 15h8v8H3v-8zm10 0h8v8h-8v-8z" />
              </svg>
            </button>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3 overflow-hidden">
            <SchematicCanvas
              schematic={schematic}
              solverResult={solverResult}
              selectedCompIds={selectedCompIds}
              selectedWireIds={selectedWireIds}
              symbolStandard={symbolStandard}
              overlays={overlays}
              isRunning={isRunning}
              recentlyFailedIds={recentlyFailedIds}
              zoom={zoom}
              pan={pan}
              svgRef={svgRef}
              onChangeZoom={setZoom}
              onChangePan={setPan}
              onSelect={(cIds, wIds) => {
                setSelectedCompIds(cIds);
                setSelectedWireIds(wIds);
              }}
              onCommitSchematic={commitSchematic}
              onToggleOverlay={(key) =>
                setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
              }
              onTransientPropChange={handleTransientPropChange}
              onSetWireProbe={handleSetWireProbe}
            />

            <BottomDock
              activeTab={dockTab}
              isOpen={dockOpen}
              events={events}
              scopeBufferRef={scopeBufferRef}
              scopeRevision={scopeRevision}
              probeTargets={probeTargets}
              isRunning={isRunning}
              schematic={schematic}
              solverResult={solverResult}
              thermalStates={thermalStates}
              mcuComponents={mcuComponents}
              activeMcuComponent={activeMcuComponent}
              activeMcuSnapshot={activeMcuSnapshot}
              enabledWidgets={enabledWidgets}
              onToggleWidget={(id) => {
                setLessonMilestones((m) => (m.toggledWidget ? m : { ...m, toggledWidget: true }));
                setEnabledWidgets((prev) =>
                  prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                );
              }}
              onResetWidgets={() =>
                setEnabledWidgets(DASHBOARD_WIDGET_DEFS.map((w) => w.id))
              }
              onExportPdf={() => setExportModalFormat('pdf')}
              onExportZip={() => setExportModalFormat('zip')}
              onChangeTab={(tab) => {
                setDockTab(tab);
                if (tab === 'architecture') {
                  setLessonMilestones((m) =>
                    m.visitedArchitecture ? m : { ...m, visitedArchitecture: true }
                  );
                }
              }}
              onToggleOpen={() => setDockOpen((o) => !o)}
              onClearEvents={() => setEvents([])}
              onClearScope={clearScopeBuffer}
              onSelectComponent={(cid) => {
                setSelectedCompIds([cid]);
                setSelectedWireIds([]);
              }}
              onSelectMcu={(cid) => {
                setActiveMcuId(cid);
                setSelectedCompIds([cid]);
                setSelectedWireIds([]);
              }}
              onUpdateMcuProgram={(cid, program) => handleTransientPropChange(cid, 'program', program)}
              onUpdateMcuClock={(cid, clockHz) => handleTransientPropChange(cid, 'clockHz', Number(clockHz))}
              onAssembleMcu={handleAssembleMcu}
              onStepMcuInstruction={handleStepMcuInstruction}
              onResetMcu={handleResetMcu}
              onToggleRun={() => setIsRunning((r) => !r)}
              onOpenMcuReference={(arch) => setMcuReferenceArch(arch)}
              onSendUartRx={handleSendUartRx}
            />
          </div>

          {/* Inspector Panel - Hidden on mobile, visible on tablet+ */}
          <div className="hidden lg:flex flex-col shrink-0 w-[280px]">
            <InspectorPanel
              schematic={schematic}
              selectedCompIds={selectedCompIds}
              selectedWireIds={selectedWireIds}
              solverResult={solverResult}
              thermalStates={thermalStates}
              onUpdateProp={(compId, key, val) => handleTransientPropChange(compId, key, val)}
              onUpdateMeta={(name, studentName) =>
                commitSchematic({ ...schematicRef.current, name, studentName }, false)
              }
              onReplaceFailedPart={handleReplaceFailedPart}
            onRotateSelected={handleRotateSelected}
            onFlipSelected={() => handleFlipSelected('x')}
            onDeleteSelected={handleDeleteSelected}
            onSelectComponent={(cid) => {
              setSelectedCompIds([cid]);
              setSelectedWireIds([]);
            }}
            onSetWireProbe={handleSetWireProbe}
            onOpenMcuDockTab={(tab) => {
              setDockOpen(true);
              setDockTab(tab);
            }}
          />
          </div>

          {/* Mobile Inspector Toggle Button */}
          <div className="lg:hidden flex flex-col items-center justify-center shrink-0 w-10">
            <button
              type="button"
              onClick={() => setShowInspector(!showInspector)}
              className="rounded-lg border border-[#E4E0F0] bg-white p-2 text-[#6C3BE8] hover:bg-[#EFEAFD] transition-colors"
              title="Toggle Inspector"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>

          {/* Lesson Panel - Shows when lesson is active */}
          {lessonPanelOpen && activeLesson && (
            <LessonPanel
              lesson={activeLesson}
              completedStepIds={completedLessonStepIds}
              onSelectLesson={handleStartLesson}
              onResetLesson={() => handleStartLesson(activeLesson.id)}
              onClose={() => setLessonPanelOpen(false)}
            />
          )}
        </div>

      {/* Modals */}
      {selfTestResults && (
        <SelfTestModal
          results={selfTestResults}
          onRerun={() => setSelfTestResults(runAllSelfTests())}
          onClose={() => setSelfTestResults(null)}
        />
      )}

      {exportModalFormat && (
        <ExportTitleModal
          format={exportModalFormat}
          initialProjectName={schematic.name}
          initialStudentName={schematic.studentName ?? ''}
          onConfirm={async (projName, stuName) => {
            const updated = { ...schematicRef.current, name: projName, studentName: stuName };
            commitSchematic(updated, false);
            const fmt = exportModalFormat;
            setExportModalFormat(null);
            try {
              if (fmt === 'svg') {
                exportCircuitSvg({
                  schematic: updated,
                  projectName: projName,
                  studentName: stuName,
                  svgViewportElement: svgRef.current,
                  overlays,
                });
              } else if (fmt === 'png') {
                await exportCircuitPng({
                  schematic: updated,
                  projectName: projName,
                  studentName: stuName,
                  svgViewportElement: svgRef.current,
                  overlays,
                });
              } else {
                const allMcuSnaps: Record<string, McuSnapshot | undefined> = {};
                for (const m of mcuComponents) {
                  allMcuSnaps[m.id] = solverResult?.telemetry[m.id]?.mcu ?? mcuFallbackSnapshots[m.id];
                }
                const now = new Date();
                if (fmt === 'pdf') {
                  let schematicPngDataUrl: string | null = null;
                  try {
                    const { blob } = await buildExportPngBlob({
                      schematic: updated,
                      projectName: projName,
                      studentName: stuName,
                      svgViewportElement: svgRef.current,
                      overlays,
                    });
                    schematicPngDataUrl = await blobToDataUrl(blob);
                  } catch {
                    // Fallback cleanly to vector schematic in PDF
                  }
                  exportPdfReport({
                    schematic: updated,
                    projectName: projName,
                    studentName: stuName,
                    solverResult,
                    thermalStates,
                    events,
                    scopeData: scopeBufferRef.current,
                    probeTargets,
                    simTimeMs,
                    failureMode,
                    enabledWidgets,
                    mcuSnapshots: allMcuSnaps,
                    schematicPngDataUrl,
                    createdDate: now,
                  });
                } else if (fmt === 'zip') {
                  await exportAllZipBundle({
                    schematic: updated,
                    projectName: projName,
                    studentName: stuName,
                    solverResult,
                    thermalStates,
                    events,
                    scopeData: scopeBufferRef.current,
                    probeTargets,
                    simTimeMs,
                    failureMode,
                    enabledWidgets,
                    mcuSnapshots: allMcuSnaps,
                    svgViewportElement: svgRef.current,
                    overlays,
                    createdDate: now,
                  });
                }
              }
              setActionError(null);
              setLessonMilestones((m) => ({ ...m, exportedCount: m.exportedCount + 1 }));
            } catch (err) {
              setActionError(
                err instanceof Error ? err.message : `Failed to export ${fmt.toUpperCase()}.`
              );
            }
          }}
          onClose={() => setExportModalFormat(null)}
        />
      )}

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {mcuReferenceArch && (
        <McuReferenceModal
          initialArch={mcuReferenceArch}
          onClose={() => setMcuReferenceArch(null)}
        />
      )}
      </div>
    </ErrorBoundary>
  );
}
