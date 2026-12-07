import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import {
  COMPARISON_TASK,
  deriveMcs51MachineCycles,
  deriveRv32iPipeline,
  formatExecTime,
  Mcs51ClockMode,
  PipelineStageTag,
  runRiscVsCiscComparison,
} from '../cpu/architectureModel';
import type { AssembleResult, McuArch, McuSnapshot, McuTraceEntry } from '../cpu/types';
import type { ComponentInstance } from '../solver/types';
import { ArchitectureBlockDiagram } from './ArchitectureBlockDiagram';

export type ArchitectureSubView = 'diagram' | 'pipeline' | 'cisc' | 'comparison';

interface ArchitecturePanelProps {
  mcuComponent: ComponentInstance | null;
  mcuList: ComponentInstance[];
  snapshot?: McuSnapshot;
  isRunning: boolean;
  onSelectMcu: (compId: string) => void;
  onStepInstruction: (compId: string) => void;
  onResetMcu: (compId: string) => void;
  onToggleRun: () => void;
  onUpdateMcuProgram?: (compId: string, program: string) => void;
  onAssembleMcu?: (compId: string, program: string) => AssembleResult;
}

const CLOCK_OPTIONS: { label: string; hz: number }[] = [
  { label: '100 Hz', hz: 100 },
  { label: '1 kHz', hz: 1_000 },
  { label: '100 kHz', hz: 100_000 },
  { label: '1 MHz', hz: 1_000_000 },
  { label: '12 MHz', hz: 12_000_000 },
];

const STAGE_STYLE: Record<PipelineStageTag, string> = {
  IF: 'bg-[#EFEAFD] text-[#4820B0] border-[#D7CBF9]',
  ID: 'bg-[#EAF4FE] text-[#14539A] border-[#C5E0FA]',
  STALL: 'bg-[#FEF9EC] text-[#9E6600] border-[#F3D792]',
  EX: 'bg-[#E4DAFC] text-[#5B2DD0] border-[#C5B2F7]',
  MEM: 'bg-[#EFFAF5] text-[#158457] border-[#B8EBD5]',
  WB: 'bg-[#F1EFF8] text-[#1B1530] border-[#DCD7EC]',
  FLUSH: 'bg-[#FDF2F2] text-[#C93338] border-[#F4C4C6]',
};

const MCS51_STATES = [
  'S1P1 Opcode',
  'S1P2',
  'S2P1',
  'S2P2',
  'S3P1 Decode',
  'S3P2',
  'S4P1 Fetch2/ALU',
  'S4P2',
  'S5P1',
  'S5P2 Exec',
  'S6P1',
  'S6P2 Write',
];

export const ArchitecturePanel: React.FC<ArchitecturePanelProps> = ({
  mcuComponent,
  mcuList,
  snapshot,
  isRunning,
  onSelectMcu,
  onStepInstruction,
  onResetMcu,
  onToggleRun,
  onUpdateMcuProgram,
  onAssembleMcu,
}) => {
  const [subView, setSubView] = useState<ArchitectureSubView>('comparison');
  const [diagramArch, setDiagramArch] = useState<McuArch>(
    mcuComponent?.type === 'mcs51_mcu' ? 'mcs51' : 'rv32i'
  );
  const [useLiveTrace, setUseLiveTrace] = useState<boolean>(true);
  const [clockHz, setClockHz] = useState<number>(COMPARISON_TASK.defaultClockHz);
  const [mcsClockMode, setMcsClockMode] = useState<Mcs51ClockMode>('12t');
  const [rvSource, setRvSource] = useState<string>(COMPARISON_TASK.rv32iSource);
  const [mcsSource, setMcsSource] = useState<string>(COMPARISON_TASK.mcs51Source);
  const [cycleTableCore, setCycleTableCore] = useState<'rv32i' | 'mcs51' | 'source'>('rv32i');
  const [diagramCursor, setDiagramCursor] = useState<number>(-1);
  const [pipelinePage, setPipelinePage] = useState<number>(0);

  const liveArch: McuArch | null = mcuComponent
    ? mcuComponent.type === 'mcs51_mcu'
      ? 'mcs51'
      : 'rv32i'
    : null;

  useEffect(() => {
    if (liveArch) {
      setDiagramArch(liveArch);
    }
  }, [liveArch, mcuComponent?.id]);

  const comparison = useMemo(
    () => runRiscVsCiscComparison(rvSource, mcsSource, clockHz, mcsClockMode),
    [rvSource, mcsSource, clockHz, mcsClockMode]
  );

  // Live trace entries from selected MCU when matching arch
  const liveRvTrace: McuTraceEntry[] = useMemo(() => {
    if (snapshot?.arch === 'rv32i' && snapshot.trace && snapshot.trace.length > 0) {
      return snapshot.trace;
    }
    return [];
  }, [snapshot]);

  const liveMcsTrace: McuTraceEntry[] = useMemo(() => {
    if (snapshot?.arch === 'mcs51' && snapshot.trace && snapshot.trace.length > 0) {
      return snapshot.trace;
    }
    return [];
  }, [snapshot]);

  const activeRvTrace =
    useLiveTrace && liveRvTrace.length > 0
      ? liveRvTrace
      : comparison.rvPipeline.rows.map((r) => r.entry);

  const activeMcsTrace =
    useLiveTrace && liveMcsTrace.length > 0
      ? liveMcsTrace
      : comparison.mcsCycleDerivation.rows.map((r) => r.entry);

  const rvPipelineDerivation = useMemo(
    () =>
      useLiveTrace && liveRvTrace.length > 0
        ? deriveRv32iPipeline(liveRvTrace)
        : comparison.rvPipeline,
    [useLiveTrace, liveRvTrace, comparison.rvPipeline]
  );

  const mcsCycleDerivation = useMemo(
    () =>
      useLiveTrace && liveMcsTrace.length > 0
        ? deriveMcs51MachineCycles(liveMcsTrace, mcsClockMode)
        : comparison.mcsCycleDerivation,
    [useLiveTrace, liveMcsTrace, mcsClockMode, comparison.mcsCycleDerivation]
  );

  // Block diagram active trace & cursor
  const diagramUsingLive = Boolean(
    useLiveTrace && snapshot && snapshot.arch === diagramArch && (snapshot.trace?.length ?? 0) > 0
  );
  const diagramTrace = diagramArch === 'rv32i' ? activeRvTrace : activeMcsTrace;
  const effectiveCursor =
    diagramTrace.length === 0
      ? -1
      : diagramCursor < 0 || diagramCursor >= diagramTrace.length
      ? diagramTrace.length - 1
      : diagramCursor;
  const diagramEntry =
    effectiveCursor >= 0 && effectiveCursor < diagramTrace.length
      ? diagramTrace[effectiveCursor]
      : null;

  const pageSize = 18;
  const pipelineMaxPage = Math.max(0, Math.ceil(rvPipelineDerivation.rows.length / pageSize) - 1);
  const safePage = Math.min(pipelinePage, pipelineMaxPage);
  const visiblePipelineRows = rvPipelineDerivation.rows.slice(
    safePage * pageSize,
    safePage * pageSize + pageSize
  );

  const minCycle =
    visiblePipelineRows.length > 0 ? visiblePipelineRows[0].ifCycle : 0;
  const maxCycle =
    visiblePipelineRows.length > 0
      ? Math.max(...visiblePipelineRows.map((r) => r.wbCycle))
      : 0;
  const cycleSpan = Math.min(40, Math.max(8, maxCycle - minCycle + 1));

  const rvMcuInCircuit = mcuList.find((c) => c.type === 'rv32i_mcu');
  const mcsMcuInCircuit = mcuList.find((c) => c.type === 'mcs51_mcu');

  const handleLoadIntoMcu = (comp: ComponentInstance, prog: string) => {
    if (!onUpdateMcuProgram || !onAssembleMcu) return;
    onUpdateMcuProgram(comp.id, prog);
    onAssembleMcu(comp.id, prog);
    onSelectMcu(comp.id);
  };

  return (
    <div className="flex h-full flex-col bg-[#FFFFFF]">
      {/* Sub-navigation & controls strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0F0] bg-[#FAF9FD] px-3 py-1.5">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              ['comparison', 'RISC vs CISC'],
              ['diagram', 'Block Diagram'],
              ['pipeline', 'RISC 5-Stage Pipeline'],
              ['cisc', 'CISC Machine Cycles'],
            ] as [ArchitectureSubView, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubView(id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                subView === id
                  ? 'bg-[#6C3BE8] text-white'
                  : 'border border-[#E4E0F0] bg-white text-[#6E6A85] hover:border-[#6C3BE8]/40 hover:text-[#1B1530]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {subView !== 'comparison' && (
            <div className="flex items-center rounded-md border border-[#E4E0F0] bg-white p-0.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => {
                  setUseLiveTrace(true);
                  setDiagramCursor(-1);
                }}
                className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 font-medium ${
                  useLiveTrace ? 'bg-[#EFEAFD] text-[#6C3BE8]' : 'text-[#6E6A85]'
                }`}
              >
                Live MCU Trace
              </button>
              <button
                type="button"
                onClick={() => {
                  setUseLiveTrace(false);
                  setDiagramCursor(0);
                }}
                className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 font-medium ${
                  !useLiveTrace ? 'bg-[#EFEAFD] text-[#6C3BE8]' : 'text-[#6E6A85]'
                }`}
              >
                Comparison Task
              </button>
            </div>
          )}

          {mcuList.length > 0 && (
            <select
              aria-label="Select MCU for live trace"
              value={mcuComponent?.id ?? ''}
              onChange={(e) => onSelectMcu(e.target.value)}
              className="rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
            >
              {mcuList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ref} ({m.type === 'rv32i_mcu' ? 'RV32I' : '8051'})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
        {/* 1. ANIMATED BLOCK DIAGRAM VIEW */}
        {subView === 'diagram' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDiagramArch('rv32i');
                    setDiagramCursor(-1);
                  }}
                  className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                    diagramArch === 'rv32i'
                      ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                      : 'border-[#E4E0F0] bg-white text-[#6E6A85]'
                  }`}
                >
                  RV32I RISC Core
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDiagramArch('mcs51');
                    setDiagramCursor(-1);
                  }}
                  className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                    diagramArch === 'mcs51'
                      ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                      : 'border-[#E4E0F0] bg-white text-[#6E6A85]'
                  }`}
                >
                  8051 CISC Core
                </button>
                <span className="ml-2 text-[11px] text-[#6E6A85]">
                  {diagramUsingLive
                    ? `Live trace from ${mcuComponent?.ref} (PC 0x${(snapshot?.pc ?? 0)
                        .toString(16)
                        .padStart(4, '0')
                        .toUpperCase()})`
                    : `Prepared Comparison Task (${diagramTrace.length} executed inst)`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {diagramUsingLive && mcuComponent ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setDiagramCursor(-1);
                        onStepInstruction(mcuComponent.id);
                      }}
                      className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8]"
                    >
                      <StepForward className="h-3 w-3 text-[#6C3BE8]" /> Step Inst
                    </button>
                    <button
                      type="button"
                      onClick={onToggleRun}
                      className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8]"
                    >
                      {isRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {isRunning ? 'Pause' : 'Run'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onResetMcu(mcuComponent.id)}
                      className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8]"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  </>
                ) : (
                  diagramTrace.length > 0 && (
                    <div className="flex items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setDiagramCursor(Math.max(0, effectiveCursor - 1))
                        }
                        disabled={effectiveCursor <= 0}
                        className="rounded border border-[#E4E0F0] bg-white p-1 text-[#1B1530] disabled:opacity-40"
                        aria-label="Previous trace instruction"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono-num min-w-[74px] text-center text-[#1B1530]">
                        Inst {effectiveCursor + 1} / {diagramTrace.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDiagramCursor(
                            Math.min(diagramTrace.length - 1, effectiveCursor + 1)
                          )
                        }
                        disabled={effectiveCursor >= diagramTrace.length - 1}
                        className="rounded border border-[#E4E0F0] bg-white p-1 text-[#1B1530] disabled:opacity-40"
                        aria-label="Next trace instruction"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_240px]">
              <div className="h-[195px] rounded-xl border border-[#E4E0F0] bg-white p-1.5">
                <ArchitectureBlockDiagram
                  arch={diagramArch}
                  latestEntry={diagramEntry}
                  snapshot={diagramUsingLive ? snapshot : undefined}
                  isAnimated={Boolean(diagramEntry) && (isRunning || !diagramUsingLive)}
                  mcsClockMode={mcsClockMode}
                />
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-[#E4E0F0] bg-[#FAF9FD] p-2.5 text-[11px]">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                    <Cpu className="h-3.5 w-3.5 text-[#6C3BE8]" />
                    Active Datapath Event
                  </div>
                  {diagramEntry ? (
                    <>
                      <div className="rounded-lg border border-[#E4E0F0] bg-white px-2 py-1.5">
                        <div className="font-mono-num text-[12px] font-semibold text-[#1B1530]">
                          {diagramEntry.mnemonic}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between font-mono-num text-[10px] text-[#6E6A85]">
                          <span>PC 0x{diagramEntry.pc.toString(16).padStart(4, '0').toUpperCase()}</span>
                          <span>{diagramEntry.bytes} B · {diagramEntry.hex}</span>
                        </div>
                      </div>
                      <div className="space-y-1 text-[10.5px] text-[#6E6A85]">
                        {diagramArch === 'rv32i' ? (
                          <>
                            <div className="flex justify-between">
                              <span>ALU / EX Unit</span>
                              <span className="font-semibold text-[#1B1530]">
                                {diagramEntry.aluActive ? 'Active' : 'Bypass'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>MEM / MMIO</span>
                              <span className="font-mono-num font-semibold text-[#1B1530]">
                                {diagramEntry.memAccess ?? 'none'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Control Unit</span>
                              <span className="font-semibold text-[#1B1530]">
                                {diagramEntry.branchTaken
                                  ? 'Redirect (Flush)'
                                  : diagramEntry.isBranch
                                  ? 'Branch Not Taken'
                                  : 'PC + 4'}
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex justify-between">
                              <span>Microcode Category</span>
                              <span className="font-semibold uppercase text-[#1B1530]">
                                {diagramEntry.ciscCategory ?? 'alu'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Machine Cycles</span>
                              <span className="font-mono-num font-semibold text-[#1B1530]">
                                {diagramEntry.baseCycles} MC ({diagramEntry.baseCycles * (mcsClockMode === '12t' ? 12 : 1)} clk @ {mcsClockMode.toUpperCase()})
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Units Touched</span>
                              <span className="font-semibold text-[#1B1530]">
                                {[
                                  diagramEntry.usesBitUnit ? 'BitProc' : null,
                                  diagramEntry.usesSfr ? 'SFR' : null,
                                  diagramEntry.usesRam ? 'IRAM' : null,
                                  diagramEntry.usesDptr ? 'DPTR' : null,
                                ]
                                  .filter(Boolean)
                                  .join(', ') || 'ACC / ALU'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="text-[#6E6A85]">
                      Run or step the MCU to animate datapath activity across blocks and buses.
                    </div>
                  )}
                </div>

                <div className="mt-2 border-t border-[#E4E0F0] pt-1.5 text-[10px] text-[#6E6A85]">
                  {diagramArch === 'rv32i'
                    ? 'Load/Store RISC: 32-bit uniform words, 32 registers, EX/MEM->EX bypass.'
                    : 'Microcoded CISC: variable 1-3 B ops, hardware bit engine & multi-cycle SFRs.'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. RISC 5-STAGE PIPELINE VIEW (TRACE-DERIVED) */}
        {subView === 'pipeline' && (
          <div className="space-y-2.5">
            {/* Explicit on-screen note that the pipeline chart is trace-derived */}
            <div className="rounded-lg border border-[#D7CBF9] bg-[#FAF8FE] px-3 py-2 text-[11px] text-[#1B1530]">
              <span className="font-semibold text-[#4820B0]">Trace-Derived Pipeline Model: </span>
              VoltBench executes RV32I functionally instruction-by-instruction. This 5-stage pipeline chart (
              <span className="font-mono-num font-semibold">IF → ID → EX → MEM → WB</span>) is{' '}
              <strong>derived from the executed trace</strong> using documented hazard rules: 1-cycle load-use interlock with EX/MEM→EX forwarding,{' '}
              <span className="font-mono-num">+2</span> flush cycles on taken conditional branches or indirect jumps, and{' '}
              <span className="font-mono-num">+1</span> flush cycle on direct <span className="font-mono-num">JAL</span>.
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
              <div className="rounded-lg border border-[#E4E0F0] bg-white px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#6E6A85]">Source</div>
                <div className="truncate text-[11.5px] font-semibold text-[#1B1530]">
                  {useLiveTrace && liveRvTrace.length > 0 ? `${mcuComponent?.ref} Live` : 'Comparison Task'}
                </div>
              </div>
              <div className="rounded-lg border border-[#E4E0F0] bg-white px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#6E6A85]">Instructions</div>
                <div className="font-mono-num text-[13px] font-semibold text-[#1B1530]">
                  {rvPipelineDerivation.instructionCount}
                </div>
              </div>
              <div className="rounded-lg border border-[#E4E0F0] bg-white px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#6E6A85]">Load-Use Stalls</div>
                <div className="font-mono-num text-[13px] font-semibold text-[#9E6600]">
                  {rvPipelineDerivation.loadUseStalls}
                </div>
              </div>
              <div className="rounded-lg border border-[#E4E0F0] bg-white px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#6E6A85]">Branch Penalties</div>
                <div className="font-mono-num text-[13px] font-semibold text-[#C93338]">
                  {rvPipelineDerivation.branchPenaltyCycles} cyc
                </div>
              </div>
              <div className="rounded-lg border border-[#E4E0F0] bg-white px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#6E6A85]">Total Cycles</div>
                <div className="font-mono-num text-[13px] font-semibold text-[#6C3BE8]">
                  {rvPipelineDerivation.totalCycles}{' '}
                  <span className="text-[10px] font-normal text-[#6E6A85]">
                    ({rvPipelineDerivation.activeCycles}+4)
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-[#E4E0F0] bg-white px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#6E6A85]">Derived CPI</div>
                <div className="font-mono-num text-[13px] font-semibold text-[#158457]">
                  {rvPipelineDerivation.totalCpi.toFixed(2)}{' '}
                  <span className="text-[10px] font-normal text-[#6E6A85]">
                    ({rvPipelineDerivation.steadyCpi.toFixed(2)} ss)
                  </span>
                </div>
              </div>
            </div>

            {/* Legend & Paging */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['IF', 'ID', 'STALL', 'EX', 'MEM', 'WB', 'FLUSH'] as PipelineStageTag[]).map((tag) => (
                  <span
                    key={tag}
                    className={`rounded border px-1.5 py-0.5 font-mono-num font-semibold ${STAGE_STYLE[tag]}`}
                  >
                    {tag}
                  </span>
                ))}
                <span className="ml-2 flex items-center gap-1 text-[#158457]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {rvPipelineDerivation.verificationDetail}
                </span>
              </div>

              {pipelineMaxPage > 0 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setPipelinePage((p) => Math.max(0, p - 1))}
                    className="rounded border border-[#E4E0F0] bg-white px-1.5 py-0.5 text-[#1B1530] disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="font-mono-num text-[#6E6A85]">
                    Window {safePage + 1}/{pipelineMaxPage + 1}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= pipelineMaxPage}
                    onClick={() => setPipelinePage((p) => Math.min(pipelineMaxPage, p + 1))}
                    className="rounded border border-[#E4E0F0] bg-white px-1.5 py-0.5 text-[#1B1530] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>

            {/* Gantt Matrix */}
            {visiblePipelineRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D8D2EA] bg-[#FAF9FD] px-4 py-6 text-center text-[12px] text-[#6E6A85]">
                No RV32I instructions executed yet. Step the RV32I MCU or switch to &quot;Comparison Task&quot;.
              </div>
            ) : (
              <div className="thin-scroll overflow-x-auto rounded-xl border border-[#E4E0F0]">
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-[#E4E0F0] bg-[#FAF9FD] text-[#6E6A85]">
                      <th className="sticky left-0 z-10 bg-[#FAF9FD] px-2 py-1 text-left font-semibold">#</th>
                      <th className="px-2 py-1 text-left font-semibold">PC</th>
                      <th className="min-w-[140px] px-2 py-1 text-left font-semibold">Instruction</th>
                      {Array.from({ length: cycleSpan }, (_, idx) => (
                        <th key={idx} className="min-w-[34px] px-0.5 py-1 text-center font-mono-num font-medium">
                          C{minCycle + idx}
                        </th>
                      ))}
                      <th className="min-w-[180px] px-2 py-1 text-left font-semibold">Hazard / Timing Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePipelineRows.map((row) => (
                      <tr key={row.entry.seq} className="border-b border-[#F1EFF8] hover:bg-[#FAF9FD]">
                        <td className="sticky left-0 bg-white px-2 py-1 font-mono-num text-[#6E6A85]">
                          {row.entry.seq}
                        </td>
                        <td className="px-2 py-1 font-mono-num text-[#6E6A85]">
                          0x{row.entry.pc.toString(16).padStart(2, '0').toUpperCase()}
                        </td>
                        <td className="px-2 py-1 font-mono-num font-medium text-[#1B1530] whitespace-nowrap">
                          {row.entry.mnemonic}
                        </td>
                        {Array.from({ length: cycleSpan }, (_, idx) => {
                          const c = minCycle + idx;
                          let tag: PipelineStageTag | null = null;
                          if (c === row.ifCycle) tag = 'IF';
                          else if (c === row.idCycle) tag = 'ID';
                          else if (row.stallCycles > 0 && c > row.idCycle && c < row.exCycle) tag = 'STALL';
                          else if (c === row.exCycle) tag = 'EX';
                          else if (c === row.memCycle) tag = 'MEM';
                          else if (c === row.wbCycle) tag = 'WB';
                          else if (row.flushedCycles.includes(c)) tag = 'FLUSH';

                          return (
                            <td key={idx} className="px-0.5 py-0.5 text-center">
                              {tag && (
                                <span
                                  className={`inline-block w-full rounded border py-0.5 font-mono-num text-[9.5px] font-semibold ${STAGE_STYLE[tag]}`}
                                >
                                  {tag}
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-2 py-1 text-[#6E6A85] whitespace-nowrap">
                          {row.hazardNote}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 3. CISC MACHINE-CYCLE VIEW (8051) */}
        {subView === 'cisc' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E0F0] bg-[#FAF9FD] px-3 py-2 text-[11px]">
              <div className="text-[#1B1530]">
                <span className="font-semibold text-[#6C3BE8]">8051 Microcoded Machine-Cycle Timing: </span>
                Variable-length 1-3 byte CISC instructions execute in{' '}
                <span className="font-mono-num font-semibold">1, 2, or 4</span> Machine Cycles (MC).{' '}
                {mcsClockMode === '12t'
                  ? 'Classic 12T mode divides each MC into 6 states (S1-S6 x P1/P2 = 12 oscillator clocks).'
                  : 'Single-cycle 1T mode runs 1 MC per clock tick (matches transient solver clockHz).'}
              </div>
              <div className="flex items-center rounded-md border border-[#E4E0F0] bg-white p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setMcsClockMode('12t')}
                  className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 font-semibold ${
                    mcsClockMode === '12t' ? 'bg-[#6C3BE8] text-white' : 'text-[#6E6A85]'
                  }`}
                >
                  Classic 12T (12 clk/MC)
                </button>
                <button
                  type="button"
                  onClick={() => setMcsClockMode('1t')}
                  className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 font-semibold ${
                    mcsClockMode === '1t' ? 'bg-[#6C3BE8] text-white' : 'text-[#6E6A85]'
                  }`}
                >
                  1T Mode (1 clk/MC)
                </button>
              </div>
            </div>

            {/* S1..S6 State Diagram Strip */}
            <div className="rounded-xl border border-[#E4E0F0] bg-white p-2">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                <span>Inside One 8051 Machine Cycle (6 States x 2 Phases = 12 Oscillator Clocks)</span>
                <span className="font-mono-num text-[#158457] normal-case font-medium">
                  {mcsCycleDerivation.verificationDetail}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
                {MCS51_STATES.map((st, idx) => (
                  <div
                    key={st}
                    className={`rounded border px-1 py-1 text-center font-mono-num text-[9.5px] ${
                      idx < 2
                        ? 'border-[#D7CBF9] bg-[#EFEAFD] text-[#4820B0]'
                        : idx < 6
                        ? 'border-[#C5E0FA] bg-[#EAF4FE] text-[#14539A]'
                        : 'border-[#B8EBD5] bg-[#EFFAF5] text-[#158457]'
                    }`}
                  >
                    {st}
                  </div>
                ))}
              </div>
            </div>

            {/* MC Timeline Grid */}
            <div className="thin-scroll max-h-[240px] overflow-auto rounded-xl border border-[#E4E0F0]">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 bg-[#FAF9FD] text-[#6E6A85]">
                  <tr className="border-b border-[#E4E0F0]">
                    <th className="px-2 py-1 text-left font-semibold">#</th>
                    <th className="px-2 py-1 text-left font-semibold">PC</th>
                    <th className="px-2 py-1 text-left font-semibold">Hex</th>
                    <th className="px-2 py-1 text-left font-semibold">Instruction</th>
                    <th className="px-2 py-1 text-center font-semibold">Len</th>
                    <th className="px-2 py-1 text-center font-semibold">MC</th>
                    <th className="px-2 py-1 text-left font-semibold">Machine-Cycle Execution Slots</th>
                    <th className="px-2 py-1 text-right font-semibold">Clocks</th>
                    <th className="px-2 py-1 text-left font-semibold">Timing Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {mcsCycleDerivation.rows.map((row) => (
                    <tr key={row.entry.seq} className="border-b border-[#F1EFF8] hover:bg-[#FAF9FD]">
                      <td className="px-2 py-1 font-mono-num text-[#6E6A85]">{row.entry.seq}</td>
                      <td className="px-2 py-1 font-mono-num text-[#6E6A85]">
                        0x{row.entry.pc.toString(16).padStart(4, '0').toUpperCase()}
                      </td>
                      <td className="px-2 py-1 font-mono-num text-[#6E6A85]">{row.entry.hex}</td>
                      <td className="px-2 py-1 font-mono-num font-medium text-[#1B1530] whitespace-nowrap">
                        {row.entry.mnemonic}
                      </td>
                      <td className="px-2 py-1 text-center font-mono-num text-[#6E6A85]">
                        {row.entry.bytes} B
                      </td>
                      <td className="px-2 py-1 text-center font-mono-num font-semibold text-[#6C3BE8]">
                        {row.mcCount} MC
                      </td>
                      <td className="px-2 py-1">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: row.mcCount }, (_, mIdx) => (
                            <span
                              key={mIdx}
                              className={`rounded border px-1.5 py-0.5 font-mono-num text-[9.5px] font-semibold ${
                                row.mcCount === 4
                                  ? 'border-[#F3D792] bg-[#FEF9EC] text-[#9E6600]'
                                  : mIdx === 0
                                  ? 'border-[#D7CBF9] bg-[#EFEAFD] text-[#4820B0]'
                                  : 'border-[#B8EBD5] bg-[#EFFAF5] text-[#158457]'
                              }`}
                            >
                              MC{row.mcStart + mIdx + 1}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-2 py-1 text-right font-mono-num text-[#1B1530]">
                        {row.oscClocks}
                      </td>
                      <td className="px-2 py-1 text-[#6E6A85] whitespace-nowrap">{row.ruleText}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. RISC VS CISC COMPARISON PANEL */}
        {subView === 'comparison' && (
          <div className="space-y-2.5">
            {/* Task Header & Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E0F0] bg-[#FAF9FD] px-3 py-2">
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-[#1B1530]">
                  Prepared Task: {COMPARISON_TASK.title}
                </div>
                <div className="text-[11px] text-[#6E6A85]">
                  {COMPARISON_TASK.description}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-[#6E6A85]">
                  <span>Clock</span>
                  <select
                    aria-label="Comparison Clock Frequency"
                    value={clockHz}
                    onChange={(e) => setClockHz(Number(e.target.value))}
                    className="rounded-md border border-[#E4E0F0] bg-white px-2 py-1 font-mono-num text-[11px] font-semibold text-[#1B1530]"
                  >
                    {CLOCK_OPTIONS.map((opt) => (
                      <option key={opt.hz} value={opt.hz}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center rounded-md border border-[#E4E0F0] bg-white p-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => setMcsClockMode('12t')}
                    className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 font-semibold ${
                      mcsClockMode === '12t' ? 'bg-[#6C3BE8] text-white' : 'text-[#6E6A85]'
                    }`}
                  >
                    8051 12T
                  </button>
                  <button
                    type="button"
                    onClick={() => setMcsClockMode('1t')}
                    className={`whitespace-nowrap shrink-0 rounded px-2 py-0.5 font-semibold ${
                      mcsClockMode === '1t' ? 'bg-[#6C3BE8] text-white' : 'text-[#6E6A85]'
                    }`}
                  >
                    8051 1T
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRvSource(COMPARISON_TASK.rv32iSource);
                    setMcsSource(COMPARISON_TASK.mcs51Source);
                    setClockHz(COMPARISON_TASK.defaultClockHz);
                  }}
                  className="flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-[#E4E0F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8]"
                >
                  <RefreshCw className="h-3 w-3 text-[#6C3BE8]" /> Reset Benchmark
                </button>
              </div>
            </div>

            {/* Side-by-Side Comparison Metrics Table */}
            <div className="overflow-x-auto rounded-xl border border-[#E4E0F0]">
              <table className="w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="border-b border-[#E4E0F0] bg-[#FAF9FD] text-[10.5px] uppercase tracking-wider text-[#6E6A85]">
                    <th className="px-3 py-1.5 text-left font-semibold">Metric</th>
                    <th className="px-3 py-1.5 text-right font-semibold text-[#4820B0]">
                      RV32I RISC (5-Stage Pipelined)
                    </th>
                    <th className="px-3 py-1.5 text-right font-semibold text-[#158457]">
                      8051 CISC ({mcsClockMode === '12t' ? 'Classic 12T' : '1T Mode'})
                    </th>
                    <th className="px-3 py-1.5 text-left font-semibold">Verification &amp; Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFF8]">
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-[#1B1530]">Functional Output</td>
                    <td className="px-3 py-1.5 text-right font-mono-num text-[#1B1530]">
                      a0 = {comparison.rv32i.sumResult}, RAM = {comparison.rv32i.ramValue}, {comparison.rv32i.gpioToggles} toggles
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-num text-[#1B1530]">
                      A = {comparison.mcs51.sumResult}, IRAM = {comparison.mcs51.ramValue}, {comparison.mcs51.gpioToggles} toggles
                    </td>
                    <td className="px-3 py-1.5 text-[11px] text-[#158457] font-medium">
                      {comparison.rv32i.sumResult === 55 &&
                      comparison.mcs51.sumResult === 55 &&
                      comparison.rv32i.gpioToggles === 6 &&
                      comparison.mcs51.gpioToggles === 6
                        ? 'Both cores match (Sum = 55, 6 toggles)'
                        : 'Output mismatch'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-[#1B1530]">Instruction Count</td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {comparison.rv32i.instructionCount}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {comparison.mcs51.instructionCount}
                    </td>
                    <td className="px-3 py-1.5 font-mono-num text-[11px] text-[#6E6A85]">
                      RV32I executes{' '}
                      {(
                        comparison.rv32i.instructionCount /
                        Math.max(1, comparison.mcs51.instructionCount)
                      ).toFixed(2)}
                      x instructions
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-[#1B1530]">Code Size</td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {comparison.rv32i.codeSizeBytes} B
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {comparison.mcs51.codeSizeBytes} B
                    </td>
                    <td className="px-3 py-1.5 font-mono-num text-[11px] text-[#6E6A85]">
                      8051 is{' '}
                      {(
                        comparison.rv32i.codeSizeBytes /
                        Math.max(1, comparison.mcs51.codeSizeBytes)
                      ).toFixed(2)}
                      x denser (1-3 B vs 4 B fixed)
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-[#1B1530]">Total Clock Cycles</td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#6C3BE8]">
                      {comparison.rv32i.totalClockCycles} clk{' '}
                      <span className="text-[10px] font-normal text-[#6E6A85]">
                        ({comparison.rvPipeline.activeCycles}+4)
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#158457]">
                      {comparison.mcs51.totalClockCycles} clk{' '}
                      <span className="text-[10px] font-normal text-[#6E6A85]">
                        ({comparison.mcs51.rawCyclesOrMc} MC)
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-[11px] text-[#158457]">
                      {comparison.rv32i.verifiedTiming && comparison.mcs51.verifiedTiming
                        ? 'Rule sums verified against core counts'
                        : 'Check timing rules'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-[#1B1530]">
                      Execution Time @ {CLOCK_OPTIONS.find((o) => o.hz === clockHz)?.label ?? `${clockHz} Hz`}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {formatExecTime(comparison.rv32i.executionTimeUs)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {formatExecTime(comparison.mcs51.executionTimeUs)}
                    </td>
                    <td className="px-3 py-1.5 font-mono-num text-[11px] text-[#6E6A85]">
                      {comparison.rv32i.executionTimeUs <= comparison.mcs51.executionTimeUs
                        ? `RV32I is ${(
                            comparison.mcs51.executionTimeUs /
                            Math.max(1e-6, comparison.rv32i.executionTimeUs)
                          ).toFixed(2)}x faster`
                        : `8051 (1T) is ${(
                            comparison.rv32i.executionTimeUs /
                            Math.max(1e-6, comparison.mcs51.executionTimeUs)
                          ).toFixed(2)}x faster`}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-[#1B1530]">Effective CPI</td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {comparison.rv32i.cpi.toFixed(2)}{' '}
                      <span className="text-[10px] font-normal text-[#6E6A85]">clk/inst</span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-num font-semibold text-[#1B1530]">
                      {comparison.mcs51.cpi.toFixed(2)}{' '}
                      <span className="text-[10px] font-normal text-[#6E6A85]">clk/inst</span>
                    </td>
                    <td className="px-3 py-1.5 text-[11px] text-[#6E6A85]">
                      RV32I: {comparison.rvPipeline.loadUseStalls} stalls,{' '}
                      {comparison.rvPipeline.branchPenaltyCycles} branch flush cyc · 8051:{' '}
                      {comparison.mcsCycleDerivation.avgMcPerInst.toFixed(2)} MC/inst
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Short Architectural Explanation */}
            <div className="rounded-xl border border-[#E4E0F0] bg-[#FAF9FD] px-3 py-2 text-[11.5px] leading-relaxed text-[#1B1530]">
              <span className="font-semibold text-[#6C3BE8]">Why they differ: </span>
              {comparison.explanation}
            </div>

            {/* Per-Instruction Cycle Table & Source Selector */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCycleTableCore('rv32i')}
                    className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                      cycleTableCore === 'rv32i'
                        ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                        : 'border-[#E4E0F0] bg-white text-[#6E6A85]'
                    }`}
                  >
                    RV32I Per-Instruction Cycle Table ({comparison.rvPipeline.instructionCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCycleTableCore('mcs51')}
                    className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                      cycleTableCore === 'mcs51'
                        ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                        : 'border-[#E4E0F0] bg-white text-[#6E6A85]'
                    }`}
                  >
                    8051 Per-Instruction Cycle Table ({comparison.mcsCycleDerivation.instructionCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCycleTableCore('source')}
                    className={`whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                      cycleTableCore === 'source'
                        ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                        : 'border-[#E4E0F0] bg-white text-[#6E6A85]'
                    }`}
                  >
                    Inspect / Edit Both Programs
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {rvMcuInCircuit && onUpdateMcuProgram && onAssembleMcu && (
                    <button
                      type="button"
                      onClick={() => handleLoadIntoMcu(rvMcuInCircuit, rvSource)}
                      className="whitespace-nowrap shrink-0 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[10.5px] font-medium text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
                    >
                      Load into {rvMcuInCircuit.ref}
                    </button>
                  )}
                  {mcsMcuInCircuit && onUpdateMcuProgram && onAssembleMcu && (
                    <button
                      type="button"
                      onClick={() => handleLoadIntoMcu(mcsMcuInCircuit, mcsSource)}
                      className="whitespace-nowrap shrink-0 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[10.5px] font-medium text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
                    >
                      Load into {mcsMcuInCircuit.ref}
                    </button>
                  )}
                </div>
              </div>

              {cycleTableCore === 'rv32i' && (
                <div className="thin-scroll max-h-[210px] overflow-auto rounded-xl border border-[#E4E0F0]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[#FAF9FD] text-[#6E6A85]">
                      <tr className="border-b border-[#E4E0F0]">
                        <th className="px-2 py-1 text-left font-semibold">#</th>
                        <th className="px-2 py-1 text-left font-semibold">PC</th>
                        <th className="px-2 py-1 text-left font-semibold">Instruction</th>
                        <th className="px-2 py-1 text-center font-semibold">Base</th>
                        <th className="px-2 py-1 text-center font-semibold">Stall</th>
                        <th className="px-2 py-1 text-center font-semibold">Flush</th>
                        <th className="px-2 py-1 text-right font-semibold">Issue Advance</th>
                        <th className="px-2 py-1 text-left font-semibold">Pipeline Schedule</th>
                        <th className="px-2 py-1 text-left font-semibold">Documented Timing Rule</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.rvPipeline.rows.map((row) => (
                        <tr key={row.entry.seq} className="border-b border-[#F1EFF8] hover:bg-[#FAF9FD]">
                          <td className="px-2 py-1 font-mono-num text-[#6E6A85]">{row.entry.seq}</td>
                          <td className="px-2 py-1 font-mono-num text-[#6E6A85]">
                            0x{row.entry.pc.toString(16).padStart(2, '0').toUpperCase()}
                          </td>
                          <td className="px-2 py-1 font-mono-num font-medium text-[#1B1530] whitespace-nowrap">
                            {row.entry.mnemonic}
                          </td>
                          <td className="px-2 py-1 text-center font-mono-num text-[#1B1530]">1</td>
                          <td className="px-2 py-1 text-center font-mono-num text-[#9E6600]">
                            {row.stallCycles > 0 ? `+${row.stallCycles}` : '0'}
                          </td>
                          <td className="px-2 py-1 text-center font-mono-num text-[#C93338]">
                            {row.branchPenalty > 0 ? `+${row.branchPenalty}` : '0'}
                          </td>
                          <td className="px-2 py-1 text-right font-mono-num font-semibold text-[#6C3BE8]">
                            {1 + row.stallCycles + row.branchPenalty}
                          </td>
                          <td className="px-2 py-1 font-mono-num text-[10px] text-[#6E6A85] whitespace-nowrap">
                            IF@C{row.ifCycle} → WB@C{row.wbCycle}
                          </td>
                          <td className="px-2 py-1 text-[#6E6A85] whitespace-nowrap">{row.ruleText}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="sticky bottom-0 border-t border-[#E4E0F0] bg-[#FAF9FD] font-semibold text-[#1B1530]">
                      <tr>
                        <td colSpan={3} className="px-2 py-1">
                          Verified Sum ({comparison.rvPipeline.instructionCount} inst + 4 fill/drain)
                        </td>
                        <td className="px-2 py-1 text-center font-mono-num">
                          {comparison.rvPipeline.instructionCount}
                        </td>
                        <td className="px-2 py-1 text-center font-mono-num text-[#9E6600]">
                          {comparison.rvPipeline.loadUseStalls}
                        </td>
                        <td className="px-2 py-1 text-center font-mono-num text-[#C93338]">
                          {comparison.rvPipeline.branchPenaltyCycles}
                        </td>
                        <td className="px-2 py-1 text-right font-mono-num text-[#6C3BE8]">
                          {comparison.rvPipeline.totalCycles} clk
                        </td>
                        <td colSpan={2} className="px-2 py-1 text-[10.5px] text-[#158457]">
                          {comparison.rvPipeline.verificationDetail}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {cycleTableCore === 'mcs51' && (
                <div className="thin-scroll max-h-[210px] overflow-auto rounded-xl border border-[#E4E0F0]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[#FAF9FD] text-[#6E6A85]">
                      <tr className="border-b border-[#E4E0F0]">
                        <th className="px-2 py-1 text-left font-semibold">#</th>
                        <th className="px-2 py-1 text-left font-semibold">PC</th>
                        <th className="px-2 py-1 text-left font-semibold">Hex</th>
                        <th className="px-2 py-1 text-left font-semibold">Instruction</th>
                        <th className="px-2 py-1 text-center font-semibold">Bytes</th>
                        <th className="px-2 py-1 text-center font-semibold">MC</th>
                        <th className="px-2 py-1 text-right font-semibold">
                          Clocks ({mcsClockMode.toUpperCase()})
                        </th>
                        <th className="px-2 py-1 text-left font-semibold">State / Documented Rule</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.mcsCycleDerivation.rows.map((row) => (
                        <tr key={row.entry.seq} className="border-b border-[#F1EFF8] hover:bg-[#FAF9FD]">
                          <td className="px-2 py-1 font-mono-num text-[#6E6A85]">{row.entry.seq}</td>
                          <td className="px-2 py-1 font-mono-num text-[#6E6A85]">
                            0x{row.entry.pc.toString(16).padStart(4, '0').toUpperCase()}
                          </td>
                          <td className="px-2 py-1 font-mono-num text-[#6E6A85]">{row.entry.hex}</td>
                          <td className="px-2 py-1 font-mono-num font-medium text-[#1B1530] whitespace-nowrap">
                            {row.entry.mnemonic}
                          </td>
                          <td className="px-2 py-1 text-center font-mono-num text-[#6E6A85]">
                            {row.entry.bytes} B
                          </td>
                          <td className="px-2 py-1 text-center font-mono-num font-semibold text-[#6C3BE8]">
                            {row.mcCount} MC
                          </td>
                          <td className="px-2 py-1 text-right font-mono-num font-semibold text-[#1B1530]">
                            {row.oscClocks}
                          </td>
                          <td className="px-2 py-1 text-[#6E6A85] whitespace-nowrap">
                            {row.stateBreakdown} · {row.ruleText}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="sticky bottom-0 border-t border-[#E4E0F0] bg-[#FAF9FD] font-semibold text-[#1B1530]">
                      <tr>
                        <td colSpan={4} className="px-2 py-1">
                          Verified Sum ({comparison.mcsCycleDerivation.instructionCount} executed inst)
                        </td>
                        <td className="px-2 py-1 text-center font-mono-num">
                          {comparison.mcs51.codeSizeBytes} B ROM
                        </td>
                        <td className="px-2 py-1 text-center font-mono-num text-[#6C3BE8]">
                          {comparison.mcsCycleDerivation.totalMachineCycles} MC
                        </td>
                        <td className="px-2 py-1 text-right font-mono-num text-[#158457]">
                          {comparison.mcsCycleDerivation.totalClockCycles} clk
                        </td>
                        <td className="px-2 py-1 text-[10.5px] text-[#158457]">
                          {comparison.mcs51.verificationDetail}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {cycleTableCore === 'source' && (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <div className="flex flex-col rounded-xl border border-[#E4E0F0] bg-[#FAF9FD] p-2">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#4820B0]">RV32I RISC Program</span>
                      {!comparison.rv32i.ok && (
                        <span className="text-[#E5484D]">{comparison.rv32i.errors[0]}</span>
                      )}
                    </div>
                    <textarea
                      value={rvSource}
                      onChange={(e) => setRvSource(e.target.value)}
                      spellCheck={false}
                      rows={9}
                      className="thin-scroll w-full rounded-lg border border-[#E4E0F0] bg-white p-2 font-mono-num text-[11px] text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col rounded-xl border border-[#E4E0F0] bg-[#FAF9FD] p-2">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#158457]">8051 CISC Program</span>
                      {!comparison.mcs51.ok && (
                        <span className="text-[#E5484D]">{comparison.mcs51.errors[0]}</span>
                      )}
                    </div>
                    <textarea
                      value={mcsSource}
                      onChange={(e) => setMcsSource(e.target.value)}
                      spellCheck={false}
                      rows={9}
                      className="thin-scroll w-full rounded-lg border border-[#E4E0F0] bg-white p-2 font-mono-num text-[11px] text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
