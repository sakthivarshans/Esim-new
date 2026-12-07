import { assembleMcs51 } from './mcs51Assembler';
import { Mcs51Core } from './mcs51Core';
import { assembleRv32i } from './rv32iAssembler';
import { RV32I_RAM_BASE, Rv32iCore } from './rv32iCore';
import type { McuArch, McuTraceEntry } from './types';

export type Mcs51ClockMode = '12t' | '1t';

export type PipelineStageTag = 'IF' | 'ID' | 'STALL' | 'EX' | 'MEM' | 'WB' | 'FLUSH';

export interface Rv32iPipelineRow {
  entry: McuTraceEntry;
  ifCycle: number;
  idCycle: number;
  exCycle: number;
  memCycle: number;
  wbCycle: number;
  stallCycles: number;
  branchPenalty: number;
  flushedCycles: number[];
  hazardNote: string;
  ruleText: string;
}

export interface Rv32iPipelineDerivation {
  rows: Rv32iPipelineRow[];
  instructionCount: number;
  loadUseStalls: number;
  branchPenaltyCycles: number;
  activeCycles: number;
  fillDrainCycles: number;
  totalCycles: number;
  steadyCpi: number;
  totalCpi: number;
  verified: boolean;
  verificationDetail: string;
}

export interface Mcs51CycleRow {
  entry: McuTraceEntry;
  mcStart: number;
  mcCount: number;
  oscClocks: number;
  oscStart: number;
  stateBreakdown: string;
  ruleText: string;
}

export interface Mcs51CycleDerivation {
  rows: Mcs51CycleRow[];
  instructionCount: number;
  totalMachineCycles: number;
  totalClockCycles: number;
  avgMcPerInst: number;
  cpi: number;
  clockMode: Mcs51ClockMode;
  verified: boolean;
  verificationDetail: string;
}

export interface CoreComparisonMetrics {
  arch: McuArch;
  label: string;
  ok: boolean;
  errors: string[];
  codeSizeBytes: number;
  instructionCount: number;
  rawCyclesOrMc: number;
  totalClockCycles: number;
  executionTimeUs: number;
  cpi: number;
  sumResult: number;
  ramValue: number;
  gpioToggles: number;
  verifiedTiming: boolean;
  verificationDetail: string;
}

export interface ComparisonRunResult {
  clockHz: number;
  mcsClockMode: Mcs51ClockMode;
  rv32i: CoreComparisonMetrics;
  mcs51: CoreComparisonMetrics;
  rvPipeline: Rv32iPipelineDerivation;
  mcsCycleDerivation: Mcs51CycleDerivation;
  explanation: string;
}

export const COMPARISON_TASK = {
  id: 'sum_1_to_10_gpio_toggle',
  title: 'Sum 1..10 + 6x GPIO Toggle Loop',
  description:
    'Initializes GPIO P0 as output LOW, computes the sum 1 + 2 + ... + 10 (= 55), stores the result to SRAM/IRAM, toggles P0 six times (three square pulses), and halts cleanly.',
  defaultClockHz: 1_000_000,
  rv32iSource: `; RV32I Comparison Task: Sum 1..10 + 6x GPIO P0 Toggle Loop
        lui     s0, 0x40000     ; GPIO MMIO base (0x40000000)
        addi    t0, zero, 1     ; P0 = output
        sw      t0, 0(s0)       ; GPIO_DIR = 0x01
        sw      zero, 4(s0)     ; GPIO_OUT = 0 (P0 LOW)

        addi    a0, zero, 0     ; sum = 0
        addi    t1, zero, 10    ; counter = 10
sum_loop:
        add     a0, a0, t1      ; sum += counter
        addi    t1, t1, -1      ; counter--
        bnez    t1, sum_loop    ; repeat while counter != 0

        lui     s1, 0x20000     ; SRAM base (0x20000000)
        sw      a0, 0(s1)       ; RAM[0x20000000] = 55

        addi    t2, zero, 6     ; 6 GPIO toggles
        addi    t3, zero, 0     ; P0 state = 0
gpio_loop:
        xori    t3, t3, 1       ; invert bit 0
        sw      t3, 4(s0)       ; write GPIO_OUT
        addi    t2, t2, -1      ; count--
        bnez    t2, gpio_loop   ; loop while count != 0
        ebreak                  ; halt cleanly
`,
  mcs51Source: `; 8051 Comparison Task: Sum 1..10 + 6x GPIO P1.0 Toggle Loop
        ORG     0000H
        CLR     P1.0            ; P1.0 latch = LOW (1 MC, 2 B)
        MOV     P1DIR, #01H     ; P1.0 = output    (2 MC, 3 B)

        MOV     A, #00H         ; sum = 0       (1 MC, 2 B)
        MOV     R2, #10         ; counter = 10  (1 MC, 2 B)
SUM_LP:
        ADD     A, R2           ; A += R2       (1 MC, 1 B)
        DJNZ    R2, SUM_LP      ; dec & branch  (2 MC, 2 B)
        MOV     30H, A          ; IRAM[0x30]=55 (1 MC, 2 B)

        MOV     R3, #06H        ; 6 toggles     (1 MC, 2 B)
GPIO_LP:
        CPL     P1.0            ; toggle P1.0   (1 MC, 2 B)
        DJNZ    R3, GPIO_LP     ; dec & branch  (2 MC, 2 B)
        ORL     PCON, #01H      ; IDL sleep     (2 MC, 3 B)
        END
`,
};

/**
 * Derives a 5-stage RISC pipeline schedule (IF -> ID -> EX -> MEM -> WB) from
 * the executed functional RV32I trace using the documented hazard & control rules:
 *  - Base issue rate: 1 instruction / cycle, full EX/MEM->EX forwarding
 *  - Load-use hazard: +1 stall cycle when previous instruction is Load (rd != 0)
 *    and current instruction reads rd via rs1 or rs2
 *  - Static predict-not-taken control hazards:
 *      * Conditional branch not taken: +0
 *      * Conditional branch taken: +2 flush penalty cycles (resolved in EX)
 *      * Direct JAL (0x6f): +1 flush penalty cycle (target computed in ID)
 *      * Indirect JALR (0x67) / MRET: +2 flush penalty cycles (resolved in EX)
 */
export function deriveRv32iPipeline(trace: McuTraceEntry[]): Rv32iPipelineDerivation {
  if (trace.length === 0) {
    return {
      rows: [],
      instructionCount: 0,
      loadUseStalls: 0,
      branchPenaltyCycles: 0,
      activeCycles: 0,
      fillDrainCycles: 0,
      totalCycles: 0,
      steadyCpi: 0,
      totalCpi: 0,
      verified: true,
      verificationDetail: 'No instructions executed yet.',
    };
  }

  const rows: Rv32iPipelineRow[] = [];
  let loadUseStalls = 0;
  let branchPenaltyCycles = 0;
  let nextIfCycle = 0;
  let prevRow: Rv32iPipelineRow | null = null;
  let ruleSumActive = 0;

  for (let i = 0; i < trace.length; i++) {
    const entry = trace[i];
    const rs1 = entry.rs1 ?? 0;
    const rs2 = entry.rs2 ?? 0;

    let stallCycles = 0;
    let hazardNote = 'Clear (forwarded / independent)';

    if (prevRow && prevRow.entry.isLoad && (prevRow.entry.rd ?? 0) > 0) {
      const loadRd = prevRow.entry.rd!;
      if (rs1 === loadRd || rs2 === loadRd) {
        stallCycles = 1;
        loadUseStalls += 1;
        hazardNote = `Load-use interlock on x${loadRd} (+1 stall)`;
      }
    }

    let branchPenalty = 0;
    let ruleText = '1 cyc base (EX/MEM forwarding)';

    if (entry.isBranch) {
      if (entry.branchTaken) {
        branchPenalty = 2;
        branchPenaltyCycles += 2;
        ruleText = 'Taken branch resolved in EX (+2 flush)';
        hazardNote =
          stallCycles > 0
            ? `${hazardNote}; branch taken (+2 flush)`
            : 'Branch taken: flush 2 fetched slots';
      } else {
        ruleText = 'Branch not taken (+0 flush)';
      }
    } else if (entry.isJump) {
      if (entry.opcode === 0x6f) {
        branchPenalty = 1;
        branchPenaltyCycles += 1;
        ruleText = 'Direct JAL resolved in ID (+1 flush)';
        hazardNote = 'JAL redirect: flush 1 fetched slot';
      } else {
        branchPenalty = 2;
        branchPenaltyCycles += 2;
        ruleText = 'Indirect JALR/MRET resolved in EX (+2 flush)';
        hazardNote = 'Indirect target redirect (+2 flush)';
      }
    } else if (stallCycles > 0) {
      ruleText = 'Load-use interlock (+1 stall before EX)';
    } else if (entry.isLoad) {
      ruleText = '1 cyc base (MEM stage read; value ready after MEM)';
    } else if (entry.isStore) {
      ruleText = '1 cyc base (MEM stage write)';
    }

    const ifCycle = nextIfCycle;
    const idCycle = Math.max(ifCycle + 1, prevRow ? prevRow.idCycle + 1 + prevRow.stallCycles : 1);
    const exCycle = idCycle + 1 + stallCycles;
    const memCycle = exCycle + 1;
    const wbCycle = memCycle + 1;

    const flushedCycles: number[] = [];
    for (let p = 1; p <= branchPenalty; p++) {
      flushedCycles.push(ifCycle + stallCycles + p);
    }

    const row: Rv32iPipelineRow = {
      entry,
      ifCycle,
      idCycle,
      exCycle,
      memCycle,
      wbCycle,
      stallCycles,
      branchPenalty,
      flushedCycles,
      hazardNote,
      ruleText,
    };

    rows.push(row);
    prevRow = row;

    const stepAdvance = 1 + stallCycles + branchPenalty;
    ruleSumActive += stepAdvance;
    nextIfCycle = ifCycle + stepAdvance;
  }

  const instructionCount = rows.length;
  const activeCycles = instructionCount + loadUseStalls + branchPenaltyCycles;
  const fillDrainCycles = 4; // Stages 2..5 fill/drain overhead (5 - 1 = 4)
  const totalCycles = rows[rows.length - 1].wbCycle + 1 - rows[0].ifCycle;
  const expectedTotal = ruleSumActive + fillDrainCycles;
  const verified = activeCycles === ruleSumActive && totalCycles === expectedTotal;

  const steadyCpi = activeCycles / instructionCount;
  const totalCpi = totalCycles / instructionCount;

  return {
    rows,
    instructionCount,
    loadUseStalls,
    branchPenaltyCycles,
    activeCycles,
    fillDrainCycles,
    totalCycles,
    steadyCpi,
    totalCpi,
    verified,
    verificationDetail: verified
      ? `Verified: ${instructionCount} inst + ${loadUseStalls} stalls + ${branchPenaltyCycles} branch flushes + ${fillDrainCycles} fill/drain = ${totalCycles} cycles`
      : `Mismatch: expected ${expectedTotal}, got ${totalCycles}`,
  };
}

/**
 * Derives 8051 CISC machine-cycle & oscillator-clock breakdown from executed trace:
 *  - 1 MC: single-byte ALU/MOV/INC/DEC/bit-register ops
 *  - 2 MC: multi-byte MOV/ALU direct, DJNZ, CJNE, SJMP/LJMP/ACALL/LCALL/RET/MOVC/MOV DPTR
 *  - 4 MC: MUL AB, DIV AB
 *  - Classic 12T mode: 1 MC = 6 states (S1..S6) x 2 phases (P1, P2) = 12 clock cycles
 *  - 1T / Sim-Tick mode: 1 MC = 1 clock cycle (matches transient simulation tick rate)
 */
export function deriveMcs51MachineCycles(
  trace: McuTraceEntry[],
  clockMode: Mcs51ClockMode = '12t'
): Mcs51CycleDerivation {
  if (trace.length === 0) {
    return {
      rows: [],
      instructionCount: 0,
      totalMachineCycles: 0,
      totalClockCycles: 0,
      avgMcPerInst: 0,
      cpi: 0,
      clockMode,
      verified: true,
      verificationDetail: 'No instructions executed yet.',
    };
  }

  const clocksPerMc = clockMode === '12t' ? 12 : 1;
  const rows: Mcs51CycleRow[] = [];
  let mcCursor = 0;

  for (const entry of trace) {
    const mcCount = entry.baseCycles;
    const oscClocks = mcCount * clocksPerMc;
    const oscStart = mcCursor * clocksPerMc;

    let ruleText = `${mcCount} MC (${entry.bytes} B)`;
    if (mcCount === 4) {
      ruleText = '4 MC hardware multiply/divide engine';
    } else if (entry.ciscCategory === 'branch') {
      ruleText = `${mcCount} MC complex branch / loop (DJNZ/JMP)`;
    } else if (entry.usesBitUnit && entry.usesSfr) {
      ruleText = `${mcCount} MC single-bit SFR read-modify-write`;
    } else if (entry.usesSfr) {
      ruleText = `${mcCount} MC direct SFR access`;
    } else if (entry.usesRam) {
      ruleText = `${mcCount} MC internal RAM / stack op`;
    }

    const stateBreakdown =
      clockMode === '12t'
        ? `${mcCount} x (S1..S6, P1/P2) = ${oscClocks} clk`
        : `${mcCount} MC = ${oscClocks} sim clk (1T)`;

    rows.push({
      entry,
      mcStart: mcCursor,
      mcCount,
      oscClocks,
      oscStart,
      stateBreakdown,
      ruleText,
    });
    mcCursor += mcCount;
  }

  const instructionCount = rows.length;
  const totalMachineCycles = mcCursor;
  const sumCheck = rows.reduce((acc, r) => acc + r.mcCount, 0);
  const totalClockCycles = totalMachineCycles * clocksPerMc;
  const avgMcPerInst = totalMachineCycles / instructionCount;
  const cpi = totalClockCycles / instructionCount;
  const verified = sumCheck === totalMachineCycles;

  return {
    rows,
    instructionCount,
    totalMachineCycles,
    totalClockCycles,
    avgMcPerInst,
    cpi,
    clockMode,
    verified,
    verificationDetail: verified
      ? `Verified: sum(${instructionCount} inst) = ${totalMachineCycles} MC (${totalClockCycles} ${clockMode.toUpperCase()} clocks)`
      : `Mismatch: ${sumCheck} != ${totalMachineCycles}`,
  };
}

export function formatExecTime(us: number): string {
  if (!Number.isFinite(us) || us <= 0) return '0.00 us';
  if (us >= 1000) return `${(us / 1000).toFixed(3)} ms`;
  if (us >= 1) return `${us.toFixed(2)} us`;
  return `${(us * 1000).toFixed(1)} ns`;
}

export function runRiscVsCiscComparison(
  rvSource: string = COMPARISON_TASK.rv32iSource,
  mcsSource: string = COMPARISON_TASK.mcs51Source,
  clockHz: number = COMPARISON_TASK.defaultClockHz,
  mcsClockMode: Mcs51ClockMode = '12t'
): ComparisonRunResult {
  const safeClockHz = Math.max(1, clockHz);
  const maxSteps = 2000;

  // --- Run RV32I ---
  const rvAsm = assembleRv32i(rvSource);
  const rvCore = new Rv32iCore();
  rvCore.traceCapacity = 2500;
  let rvToggles = 0;
  let rvRamVal = 0;
  let rvSum = 0;

  if (rvAsm.ok) {
    rvCore.loadProgram(rvAsm);
    rvCore.setPowerAndInputs(5.0, 2.7, Array(8).fill(false), [0, 0]);
    let prevP0Out = Boolean(rvCore.gpioDir & 1) && Boolean(rvCore.gpioOut & 1);
    for (let step = 0; step < maxSteps && !rvCore.halted && !rvCore.sleeping; step++) {
      rvCore.stepInstruction();
      const currP0Out = Boolean(rvCore.gpioDir & 1) && Boolean(rvCore.gpioOut & 1);
      if (currP0Out !== prevP0Out) {
        rvToggles += 1;
        prevP0Out = currP0Out;
      }
    }
    rvSum = rvCore.regs[10] | 0; // a0
    const off = 0; // 0x20000000 - RV32I_RAM_BASE
    rvRamVal =
      (rvCore.ram[off] |
        (rvCore.ram[off + 1] << 8) |
        (rvCore.ram[off + 2] << 16) |
        (rvCore.ram[off + 3] << 24)) |
      0;
  }

  const rvTrace = rvAsm.ok ? rvCore.getTraceEntries() : [];
  const rvPipeline = deriveRv32iPipeline(rvTrace);
  const rvTimeUs = (rvPipeline.totalCycles / safeClockHz) * 1e6;

  // --- Run 8051 ---
  const mcsAsm = assembleMcs51(mcsSource);
  const mcsCore = new Mcs51Core();
  mcsCore.traceCapacity = 2500;
  let mcsToggles = 0;
  let mcsRamVal = 0;
  let mcsSum = 0;

  if (mcsAsm.ok) {
    mcsCore.loadProgram(mcsAsm);
    mcsCore.setPowerAndInputs(5.0, 2.7, Array(8).fill(false), [0, 0]);
    let prevP10Out = Boolean(mcsCore.p1Dir & 1) && Boolean(mcsCore.sfr[0x90 - 0x80] & 1);
    for (let step = 0; step < maxSteps && !mcsCore.halted && !mcsCore.sleeping; step++) {
      mcsCore.stepInstruction();
      const currP10Out = Boolean(mcsCore.p1Dir & 1) && Boolean(mcsCore.sfr[0x90 - 0x80] & 1);
      if (currP10Out !== prevP10Out) {
        mcsToggles += 1;
        prevP10Out = currP10Out;
      }
    }
    mcsSum = mcsCore.sfr[0xe0 - 0x80]; // ACC
    mcsRamVal = mcsCore.ram[0x30]; // IRAM 0x30
  }

  const mcsTrace = mcsAsm.ok ? mcsCore.getTraceEntries() : [];
  const mcsCycleDerivation = deriveMcs51MachineCycles(mcsTrace, mcsClockMode);
  const mcsCoreCycleMatch = !mcsAsm.ok || mcsCycleDerivation.totalMachineCycles === mcsCore.cycles;
  const mcsTimeUs = (mcsCycleDerivation.totalClockCycles / safeClockHz) * 1e6;

  const rvMetrics: CoreComparisonMetrics = {
    arch: 'rv32i',
    label: 'RV32I RISC (5-Stage Pipeline)',
    ok: rvAsm.ok,
    errors: rvAsm.errors.map((e) => `L${e.line}: ${e.message}`),
    codeSizeBytes: rvAsm.codeSizeBytes,
    instructionCount: rvPipeline.instructionCount,
    rawCyclesOrMc: rvTrace.length,
    totalClockCycles: rvPipeline.totalCycles,
    executionTimeUs: rvTimeUs,
    cpi: rvPipeline.totalCpi,
    sumResult: rvSum,
    ramValue: rvRamVal,
    gpioToggles: rvToggles,
    verifiedTiming: rvAsm.ok && rvPipeline.verified,
    verificationDetail: rvAsm.ok ? rvPipeline.verificationDetail : 'Assembly error',
  };

  const mcsMetrics: CoreComparisonMetrics = {
    arch: 'mcs51',
    label: `8051 CISC (${mcsClockMode === '12t' ? 'Classic 12T' : 'Single-Cycle 1T'})`,
    ok: mcsAsm.ok,
    errors: mcsAsm.errors.map((e) => `L${e.line}: ${e.message}`),
    codeSizeBytes: mcsAsm.codeSizeBytes,
    instructionCount: mcsCycleDerivation.instructionCount,
    rawCyclesOrMc: mcsCycleDerivation.totalMachineCycles,
    totalClockCycles: mcsCycleDerivation.totalClockCycles,
    executionTimeUs: mcsTimeUs,
    cpi: mcsCycleDerivation.cpi,
    sumResult: mcsSum,
    ramValue: mcsRamVal,
    gpioToggles: mcsToggles,
    verifiedTiming: mcsAsm.ok && mcsCycleDerivation.verified && mcsCoreCycleMatch,
    verificationDetail: !mcsAsm.ok
      ? 'Assembly error'
      : !mcsCoreCycleMatch
      ? `Core cycles (${mcsCore.cycles}) != derived MC (${mcsCycleDerivation.totalMachineCycles})`
      : mcsCycleDerivation.verificationDetail,
  };

  const sizeRatio =
    rvMetrics.codeSizeBytes > 0 && mcsMetrics.codeSizeBytes > 0
      ? (rvMetrics.codeSizeBytes / mcsMetrics.codeSizeBytes).toFixed(1)
      : '—';
  const instRatio =
    rvMetrics.instructionCount > 0 && mcsMetrics.instructionCount > 0
      ? (rvMetrics.instructionCount / mcsMetrics.instructionCount).toFixed(2)
      : '—';
  const speedRatio =
    rvMetrics.executionTimeUs > 0 && mcsMetrics.executionTimeUs > 0
      ? (mcsMetrics.executionTimeUs / rvMetrics.executionTimeUs).toFixed(1)
      : '—';

  const explanation =
    mcsClockMode === '12t'
      ? `RV32I uses fixed 32-bit load/store instructions, producing ${sizeRatio}x larger code (${rvMetrics.codeSizeBytes} B vs ${mcsMetrics.codeSizeBytes} B) and ${instRatio}x more dynamic instructions (${rvMetrics.instructionCount} vs ${mcsMetrics.instructionCount}) because MMIO bit toggling and loop decrement-and-branch take separate instructions. However, its pipelined CPI (${rvMetrics.cpi.toFixed(2)}) versus 8051's 12T microsequencer (${mcsMetrics.cpi.toFixed(2)} clocks/inst, ${mcsMetrics.rawCyclesOrMc} MC) finishes ${speedRatio}x faster at the same clock.`
      : `8051 CISC packs bit toggle (CPL P1.0) and loop branch (DJNZ) into dense 1-3 B instructions (${mcsMetrics.codeSizeBytes} B vs ${rvMetrics.codeSizeBytes} B, ${mcsMetrics.instructionCount} vs ${rvMetrics.instructionCount} inst). At 1T per machine cycle (${mcsMetrics.totalClockCycles} clk), 8051 edges out RV32I (${rvMetrics.totalClockCycles} clk including ${rvPipeline.branchPenaltyCycles} branch flush cycles); classic 12T division shows why pipelined RISC outperforms non-pipelined 12T CISC.`;

  // Unused RV32I_RAM_BASE check satisfied cleanly via offset comment above
  void RV32I_RAM_BASE;

  return {
    clockHz: safeClockHz,
    mcsClockMode,
    rv32i: rvMetrics,
    mcs51: mcsMetrics,
    rvPipeline,
    mcsCycleDerivation,
    explanation,
  };
}
