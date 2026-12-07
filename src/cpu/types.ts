export type McuArch = 'rv32i' | 'mcs51';

export interface AssemblerError {
  line: number; // 1-based line number
  message: string;
}

export interface ListingLine {
  line: number; // 1-based line number
  address: number;
  hexBytes: string;
  source: string;
}

export interface AssembleResult {
  ok: boolean;
  arch: McuArch;
  rom: Uint8Array;
  codeSizeBytes: number;
  errors: AssemblerError[];
  listing: ListingLine[];
  lineToAddr: Record<number, number>;
  addrToLine: Record<number, number>;
  symbols: Record<string, number>;
}

export interface McuTraceEntry {
  seq: number;
  pc: number;
  line: number;
  hex: string;
  mnemonic: string;
  bytes: number;
  baseCycles: number;
  // RV32I pipeline metadata
  opcode?: number;
  rd?: number;
  rs1?: number;
  rs2?: number;
  isLoad?: boolean;
  isStore?: boolean;
  isBranch?: boolean;
  isJump?: boolean;
  branchTaken?: boolean;
  memAccess?: 'none' | 'ram_r' | 'ram_w' | 'mmio_r' | 'mmio_w';
  aluActive?: boolean;
  regWriteActive?: boolean;
  // 8051 CISC metadata
  ciscCategory?: 'alu' | 'mov' | 'branch' | 'bit' | 'muldiv' | 'stack' | 'nop';
  usesDptr?: boolean;
  usesRam?: boolean;
  usesSfr?: boolean;
  usesBitUnit?: boolean;
}

export interface McuPinTarget {
  pinId: string; // 'p0'..'p7' | 'tx'
  mode: 'hiz' | 'high' | 'low' | 'pwm';
  duty?: number; // 0..1 when pwm
  /** Instantaneous digital logic level for transient waveform at current cycle */
  instantHigh?: boolean;
}

export interface McuRegisterEntry {
  name: string;
  alias?: string;
  value: number;
  widthBits: 8 | 16 | 32;
  changed?: boolean;
}

export interface McuFlagEntry {
  name: string;
  value: boolean | number;
}

export interface McuSnapshot {
  arch: McuArch;
  pc: number;
  cycles: number;
  currentLine: number; // 1-based source line or 0 if unknown
  halted: boolean;
  sleeping: boolean;
  brownOut: boolean;
  vccVoltage: number;
  registers: McuRegisterEntry[];
  flags: McuFlagEntry[];
  gpioDir: number; // 8-bit bitmask (1 = output, 0 = input)
  gpioOut: number; // 8-bit output latch
  gpioIn: number; // 8-bit sampled input
  pwmEnabled: number; // bit 0 = PWM0 (P2), bit 1 = PWM1 (P3)
  pwmDuty: [number, number]; // 0..255
  adcRaw: [number, number]; // 0..1023
  timerCount: number;
  irqPending: number;
  uartTxText: string;
  romPreview: Uint8Array;
  ramPreview: Uint8Array;
  sfrOrMmioPreview: { label: string; addr: number; value: number; changed?: boolean }[];
  changedRamAddrs: number[];
  codeSizeBytes?: number;
  trace?: McuTraceEntry[];
}

export interface McuExecutionOutcome {
  wokeFromSleep: boolean;
  gpioChanged: boolean;
  uartEmitted: string;
  brownOutTriggered: boolean;
}
