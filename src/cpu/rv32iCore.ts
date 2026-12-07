import { RV32I_ABI_NAMES } from './rv32iAssembler';
import type {
  AssembleResult,
  McuExecutionOutcome,
  McuPinTarget,
  McuRegisterEntry,
  McuSnapshot,
  McuTraceEntry,
} from './types';

export const RV32I_ROM_SIZE = 4096;
export const RV32I_RAM_BASE = 0x20000000;
export const RV32I_RAM_SIZE = 1024;
export const RV32I_MMIO_BASE = 0x40000000;

export class Rv32iCore {
  rom = new Uint8Array(RV32I_ROM_SIZE);
  ram = new Uint8Array(RV32I_RAM_SIZE);
  regs = new Int32Array(32);
  pc = 0;
  cycles = 0;
  halted = false;
  sleeping = false;
  brownOut = false;
  vccVoltage = 5.0;

  // Peripherals
  gpioDir = 0;
  gpioOut = 0;
  gpioIn = 0;
  gpioPu = 0;
  prevPin4 = false;

  pwmEn = 0;
  pwmDuty: [number, number] = [0, 0];
  pwmDiv = 1;
  pwmSubCnt = 0;
  pwmPhase = 0; // 0..255

  adcCtrl = 0x80; // ready
  adcRaw: [number, number] = [0, 0];

  uartTxLog = '';
  uartTxDelta = '';
  uartRxQueue: number[] = [];
  uartTxHoldCycles = 0;

  tmrCtrl = 0;
  tmrCnt = 0;
  tmrCmp = 1000;

  irqEn = 0;
  irqPend = 0;
  irqVec = 0;
  mepc = 0;
  inIsr = false;

  // Flags computed from latest ALU result for educational visibility
  flagZ = false;
  flagN = false;
  flagC = false;

  addrToLine: Record<number, number> = {};
  codeSizeBytes = 0;
  changedRegs = new Set<number>();
  changedRamAddrs = new Set<number>();
  changedMmio = new Set<number>();

  // Lightweight circular execution trace (zero string allocation in hot loop)
  traceCapacity = 64;
  private traceSeq = 0;
  private traceBuf: { seq: number; pc: number; instr: number; nextPc: number; memCode: number }[] = [];
  private traceWriteIdx = 0;

  loadProgram(assembled: AssembleResult): void {
    this.rom.fill(0);
    const len = Math.min(this.rom.length, assembled.rom.length);
    this.rom.set(assembled.rom.subarray(0, len));
    this.addrToLine = { ...assembled.addrToLine };
    this.codeSizeBytes = assembled.codeSizeBytes;
    this.reset();
  }

  reset(): void {
    this.ram.fill(0);
    this.regs.fill(0);
    this.regs[2] = RV32I_RAM_BASE + RV32I_RAM_SIZE; // sp
    this.pc = 0;
    this.cycles = 0;
    this.halted = false;
    this.sleeping = false;
    this.gpioDir = 0;
    this.gpioOut = 0;
    this.gpioPu = 0;
    this.prevPin4 = false;
    this.pwmEn = 0;
    this.pwmDuty = [0, 0];
    this.pwmDiv = 1;
    this.pwmSubCnt = 0;
    this.pwmPhase = 0;
    this.adcCtrl = 0x80;
    this.tmrCtrl = 0;
    this.tmrCnt = 0;
    this.tmrCmp = 1000;
    this.irqEn = 0;
    this.irqPend = 0;
    this.irqVec = 0;
    this.mepc = 0;
    this.inIsr = false;
    this.flagZ = false;
    this.flagN = false;
    this.flagC = false;
    this.uartTxLog = '';
    this.uartTxDelta = '';
    this.uartRxQueue = [];
    this.uartTxHoldCycles = 0;
    this.changedRegs.clear();
    this.changedRamAddrs.clear();
    this.changedMmio.clear();
    this.traceSeq = 0;
    this.traceBuf = [];
    this.traceWriteIdx = 0;
  }

  pushUartRx(bytes: number[]): void {
    for (const b of bytes) {
      if (this.uartRxQueue.length < 256) {
        this.uartRxQueue.push(b & 0xff);
      }
    }
  }

  setPowerAndInputs(
    vcc: number,
    vBrownOut: number,
    pinInputs: boolean[],
    adcVolts: [number, number]
  ): boolean {
    this.vccVoltage = vcc;
    const prevBor = this.brownOut;
    if (vcc < vBrownOut) {
      if (!this.brownOut) {
        this.brownOut = true;
        this.reset();
        return true;
      }
      return false;
    }
    if (this.brownOut && vcc >= vBrownOut + 0.15) {
      this.brownOut = false;
      this.reset();
    }

    let inMask = 0;
    for (let i = 0; i < 8; i++) {
      if (pinInputs[i]) inMask |= 1 << i;
    }
    this.gpioIn = inMask;

    // External INT0 rising edge on P4
    const p4Now = Boolean(pinInputs[4]);
    if (p4Now && !this.prevPin4 && (this.irqEn & 0x02)) {
      this.irqPend |= 0x02;
    }
    this.prevPin4 = p4Now;

    const vRef = Math.max(0.5, vcc);
    this.adcRaw[0] = Math.max(0, Math.min(1023, Math.round((adcVolts[0] / vRef) * 1023)));
    this.adcRaw[1] = Math.max(0, Math.min(1023, Math.round((adcVolts[1] / vRef) * 1023)));

    return prevBor !== this.brownOut;
  }

  private readMem8(addr: number): number {
    const u = addr >>> 0;
    if (u < RV32I_ROM_SIZE) return this.rom[u];
    if (u >= RV32I_RAM_BASE && u < RV32I_RAM_BASE + RV32I_RAM_SIZE) {
      return this.ram[u - RV32I_RAM_BASE];
    }
    if (u >= RV32I_MMIO_BASE && u < RV32I_MMIO_BASE + 0x100) {
      const word = this.readMmioWord(u & ~3);
      return (word >>> ((u & 3) * 8)) & 0xff;
    }
    return 0;
  }

  private readMem32(addr: number): number {
    const u = (addr >>> 0) & ~3;
    if (u + 3 < RV32I_ROM_SIZE) {
      return (
        this.rom[u] |
        (this.rom[u + 1] << 8) |
        (this.rom[u + 2] << 16) |
        (this.rom[u + 3] << 24)
      ) | 0;
    }
    if (u >= RV32I_RAM_BASE && u + 3 < RV32I_RAM_BASE + RV32I_RAM_SIZE) {
      const o = u - RV32I_RAM_BASE;
      return (
        this.ram[o] |
        (this.ram[o + 1] << 8) |
        (this.ram[o + 2] << 16) |
        (this.ram[o + 3] << 24)
      ) | 0;
    }
    if (u >= RV32I_MMIO_BASE && u < RV32I_MMIO_BASE + 0x100) {
      return this.readMmioWord(u) | 0;
    }
    return 0;
  }

  private writeMem8(addr: number, val: number): void {
    const u = addr >>> 0;
    const b = val & 0xff;
    if (u >= RV32I_RAM_BASE && u < RV32I_RAM_BASE + RV32I_RAM_SIZE) {
      const idx = u - RV32I_RAM_BASE;
      if (this.ram[idx] !== b) this.changedRamAddrs.add(idx);
      this.ram[idx] = b;
      return;
    }
    if (u >= RV32I_MMIO_BASE && u < RV32I_MMIO_BASE + 0x100) {
      this.writeMmioWord(u & ~3, b);
    }
  }

  private writeMem32(addr: number, val: number): void {
    const u = (addr >>> 0) & ~3;
    if (u >= RV32I_RAM_BASE && u + 3 < RV32I_RAM_BASE + RV32I_RAM_SIZE) {
      const o = u - RV32I_RAM_BASE;
      const bytes = [val & 0xff, (val >>> 8) & 0xff, (val >>> 16) & 0xff, (val >>> 24) & 0xff];
      for (let i = 0; i < 4; i++) {
        if (this.ram[o + i] !== bytes[i]) this.changedRamAddrs.add(o + i);
        this.ram[o + i] = bytes[i];
      }
      return;
    }
    if (u >= RV32I_MMIO_BASE && u < RV32I_MMIO_BASE + 0x100) {
      this.writeMmioWord(u, val);
    }
  }

  private readMmioWord(addr: number): number {
    switch (addr >>> 0) {
      case 0x40000000: return this.gpioDir;
      case 0x40000004: return this.gpioOut;
      case 0x40000008: return this.gpioIn;
      case 0x4000000c: return this.gpioPu;
      case 0x40000010: return this.pwmEn;
      case 0x40000014: return this.pwmDuty[0];
      case 0x40000018: return this.pwmDuty[1];
      case 0x4000001c: return this.pwmDiv;
      case 0x40000020: return this.adcCtrl | 0x80;
      case 0x40000024: {
        const ch = (this.adcCtrl >> 1) & 1;
        return this.adcRaw[ch];
      }
      case 0x40000028: return this.adcRaw[0];
      case 0x4000002c: return this.adcRaw[1];
      case 0x40000030: return 0;
      case 0x40000034: return this.uartRxQueue.length > 0 ? this.uartRxQueue.shift()! : 0;
      case 0x40000038: return 0x01 | (this.uartRxQueue.length > 0 ? 0x02 : 0x00);
      case 0x40000040: return this.tmrCtrl;
      case 0x40000044: return this.tmrCnt >>> 0;
      case 0x40000048: return this.tmrCmp >>> 0;
      case 0x40000050: return this.irqEn;
      case 0x40000054: return this.irqPend;
      case 0x40000058: return this.irqVec >>> 0;
      default: return 0;
    }
  }

  private writeMmioWord(addr: number, val: number): void {
    const a = addr >>> 0;
    this.changedMmio.add(a);
    switch (a) {
      case 0x40000000:
        this.gpioDir = val & 0xff;
        break;
      case 0x40000004:
        this.gpioOut = val & 0xff;
        break;
      case 0x4000000c:
        this.gpioPu = val & 0xff;
        break;
      case 0x40000010:
        this.pwmEn = val & 0x03;
        break;
      case 0x40000014:
        this.pwmDuty[0] = Math.max(0, Math.min(255, val & 0xfff));
        break;
      case 0x40000018:
        this.pwmDuty[1] = Math.max(0, Math.min(255, val & 0xfff));
        break;
      case 0x4000001c:
        this.pwmDiv = Math.max(1, val & 0xffff);
        break;
      case 0x40000020:
        this.adcCtrl = (val & 0x03) | 0x80;
        break;
      case 0x40000030: {
        const ch = String.fromCharCode(val & 0xff);
        this.uartTxLog = (this.uartTxLog + ch).slice(-8000);
        this.uartTxDelta += ch;
        this.uartTxHoldCycles = 8;
        break;
      }
      case 0x40000040: {
        if (val & 0x04) this.tmrCtrl &= ~0x04;
        this.tmrCtrl = (this.tmrCtrl & 0x04) | (val & 0x03);
        break;
      }
      case 0x40000044:
        this.tmrCnt = val >>> 0;
        break;
      case 0x40000048:
        this.tmrCmp = Math.max(1, val >>> 0);
        break;
      case 0x40000050:
        this.irqEn = val & 0x03;
        break;
      case 0x40000054:
        this.irqPend &= ~(val & 0x03);
        break;
      case 0x40000058:
        this.irqVec = val >>> 0;
        break;
    }
  }

  private tickPeripherals(cyclesCount: number): boolean {
    let woke = false;

    // PWM counter
    if (this.pwmEn !== 0) {
      const totalSub = this.pwmSubCnt + cyclesCount;
      const div = Math.max(1, this.pwmDiv);
      const ticks = Math.floor(totalSub / div);
      this.pwmSubCnt = totalSub % div;
      this.pwmPhase = (this.pwmPhase + ticks) & 0xff;
    }

    if (this.uartTxHoldCycles > 0) {
      this.uartTxHoldCycles = Math.max(0, this.uartTxHoldCycles - cyclesCount);
    }

    // Timer 0 counter
    if (this.tmrCtrl & 0x01) {
      this.tmrCnt += cyclesCount;
      const cmp = Math.max(1, this.tmrCmp);
      if (this.tmrCnt >= cmp) {
        this.tmrCnt %= cmp;
        this.tmrCtrl |= 0x04;
        if (this.tmrCtrl & 0x02) {
          this.irqPend |= 0x01;
        }
      }
    }

    // Wake up if an enabled interrupt is pending
    if ((this.irqPend & this.irqEn) !== 0 && !this.inIsr && this.irqVec !== 0) {
      if (this.sleeping) {
        this.sleeping = false;
        woke = true;
      }
      this.mepc = this.pc;
      this.pc = this.irqVec;
      this.inIsr = true;
    } else if ((this.irqPend & this.irqEn) !== 0 && this.sleeping) {
      this.sleeping = false;
      woke = true;
    }

    return woke;
  }

  private getPinDriveSig(): number {
    let sig = 0;
    for (let i = 0; i < 8; i++) {
      let stateBits = 0; // 0=hiz, 1=low, 2=high
      if (this.brownOut) {
        stateBits = 0;
      } else if (i === 2 && (this.pwmEn & 0x01)) {
        stateBits = this.pwmPhase < this.pwmDuty[0] ? 2 : 1;
      } else if (i === 3 && (this.pwmEn & 0x02)) {
        stateBits = this.pwmPhase < this.pwmDuty[1] ? 2 : 1;
      } else if ((this.gpioDir >>> i) & 1) {
        stateBits = ((this.gpioOut >>> i) & 1) ? 2 : 1;
      }
      sig |= stateBits << (i * 2);
    }
    const txHigh = this.uartTxHoldCycles === 0 || (this.uartTxHoldCycles & 1) === 0;
    sig |= (txHigh ? 1 : 0) << 16;
    sig |= (this.gpioPu & 0xff) << 17;
    return sig;
  }

  stepInstruction(clearDelta = true): McuExecutionOutcome {
    if (clearDelta) {
      this.changedRegs.clear();
      this.changedRamAddrs.clear();
      this.changedMmio.clear();
      this.uartTxDelta = '';
    }

    if (this.brownOut || this.halted) {
      return {
        wokeFromSleep: false,
        gpioChanged: false,
        uartEmitted: '',
        brownOutTriggered: this.brownOut,
      };
    }

    const prevSig = this.getPinDriveSig();

    if (this.sleeping) {
      this.cycles++;
      const woke = this.tickPeripherals(1);
      return {
        wokeFromSleep: woke,
        gpioChanged: this.getPinDriveSig() !== prevSig,
        uartEmitted: '',
        brownOutTriggered: false,
      };
    }

    const execPc = this.pc >>> 0;
    const instr = this.readMem32(execPc) >>> 0;
    const opcode = instr & 0x7f;
    const rd = (instr >>> 7) & 0x1f;
    const funct3 = (instr >>> 12) & 0x7;
    const rs1 = (instr >>> 15) & 0x1f;
    const rs2 = (instr >>> 20) & 0x1f;
    const funct7 = (instr >>> 25) & 0x7f;
    let memCode = 0; // 0=none, 1=ram_r, 2=ram_w, 3=mmio_r, 4=mmio_w

    const immI = (instr >> 20);
    const immS = (((instr >> 25) << 5) | ((instr >>> 7) & 0x1f));
    const immB =
      (((instr >> 31) << 12) |
        (((instr >>> 7) & 1) << 11) |
        (((instr >>> 25) & 0x3f) << 5) |
        (((instr >>> 8) & 0xf) << 1));
    const immU = instr & 0xfffff000;
    const immJ =
      (((instr >> 31) << 20) |
        (((instr >>> 12) & 0xff) << 12) |
        (((instr >>> 20) & 1) << 11) |
        (((instr >>> 21) & 0x3ff) << 1));

    const writeRd = (val: number) => {
      if (rd === 0) return;
      const v = val | 0;
      if (this.regs[rd] !== v) this.changedRegs.add(rd);
      this.regs[rd] = v;
      this.flagZ = v === 0;
      this.flagN = v < 0;
    };

    const a = this.regs[rs1] | 0;
    const b = this.regs[rs2] | 0;
    let nextPc = (this.pc + 4) >>> 0;

    switch (opcode) {
      case 0x37: // LUI
        writeRd(immU);
        break;
      case 0x17: // AUIPC
        writeRd((this.pc + immU) | 0);
        break;
      case 0x6f: // JAL
        writeRd(nextPc);
        nextPc = (this.pc + immJ) >>> 0;
        break;
      case 0x67: // JALR
        writeRd(nextPc);
        nextPc = ((a + immI) & ~1) >>> 0;
        break;
      case 0x63: {
        let take = false;
        switch (funct3) {
          case 0: take = a === b; break;
          case 1: take = a !== b; break;
          case 4: take = a < b; break;
          case 5: take = a >= b; break;
          case 6: take = (a >>> 0) < (b >>> 0); break;
          case 7: take = (a >>> 0) >= (b >>> 0); break;
        }
        if (take) nextPc = (this.pc + immB) >>> 0;
        break;
      }
      case 0x03: {
        const addr = (a + immI) >>> 0;
        memCode = addr >= RV32I_MMIO_BASE ? 3 : 1;
        switch (funct3) {
          case 0: {
            const v = this.readMem8(addr);
            writeRd((v << 24) >> 24);
            break;
          }
          case 1: {
            const v = this.readMem8(addr) | (this.readMem8(addr + 1) << 8);
            writeRd((v << 16) >> 16);
            break;
          }
          case 2:
            writeRd(this.readMem32(addr));
            break;
          case 4:
            writeRd(this.readMem8(addr));
            break;
          case 5:
            writeRd(this.readMem8(addr) | (this.readMem8(addr + 1) << 8));
            break;
        }
        break;
      }
      case 0x23: {
        const addr = (a + immS) >>> 0;
        memCode = addr >= RV32I_MMIO_BASE ? 4 : 2;
        switch (funct3) {
          case 0:
            this.writeMem8(addr, b);
            break;
          case 1:
            this.writeMem8(addr, b);
            this.writeMem8(addr + 1, b >>> 8);
            break;
          case 2:
            this.writeMem32(addr, b);
            break;
        }
        break;
      }
      case 0x13: {
        const shamt = immI & 0x1f;
        switch (funct3) {
          case 0: {
            const sum = (a >>> 0) + (immI >>> 0);
            this.flagC = sum > 0xffffffff;
            writeRd(a + immI);
            break;
          }
          case 2: writeRd(a < immI ? 1 : 0); break;
          case 3: writeRd((a >>> 0) < (immI >>> 0) ? 1 : 0); break;
          case 4: writeRd(a ^ immI); break;
          case 6: writeRd(a | immI); break;
          case 7: writeRd(a & immI); break;
          case 1: writeRd(a << shamt); break;
          case 5: writeRd((instr & 0x40000000) ? a >> shamt : a >>> shamt); break;
        }
        break;
      }
      case 0x33: {
        const shamt = b & 0x1f;
        switch (funct3) {
          case 0:
            if (funct7 === 0x20) {
              this.flagC = (a >>> 0) < (b >>> 0);
              writeRd(a - b);
            } else {
              this.flagC = (a >>> 0) + (b >>> 0) > 0xffffffff;
              writeRd(a + b);
            }
            break;
          case 1: writeRd(a << shamt); break;
          case 2: writeRd(a < b ? 1 : 0); break;
          case 3: writeRd((a >>> 0) < (b >>> 0) ? 1 : 0); break;
          case 4: writeRd(a ^ b); break;
          case 5: writeRd(funct7 === 0x20 ? a >> shamt : a >>> shamt); break;
          case 6: writeRd(a | b); break;
          case 7: writeRd(a & b); break;
        }
        break;
      }
      case 0x73: {
        if (instr === 0x10500073) {
          // WFI
          this.sleeping = true;
        } else if (instr === 0x30200073) {
          // MRET
          this.inIsr = false;
          nextPc = this.mepc >>> 0;
        } else if (instr === 0x00100073 || instr === 0x00000073) {
          // EBREAK / ECALL: halt if no handler
          this.halted = true;
        }
        break;
      }
      default:
        // Treat unknown/zero word at end of program gracefully
        if (instr === 0) this.halted = true;
        break;
    }

    this.pc = nextPc < RV32I_ROM_SIZE ? nextPc : 0;
    this.cycles++;

    const cap = Math.max(16, this.traceCapacity);
    const rec = { seq: ++this.traceSeq, pc: execPc, instr, nextPc: this.pc, memCode };
    if (this.traceBuf.length < cap) {
      this.traceBuf.push(rec);
    } else {
      this.traceBuf[this.traceWriteIdx] = rec;
      this.traceWriteIdx = (this.traceWriteIdx + 1) % cap;
    }

    const woke = this.tickPeripherals(1);

    return {
      wokeFromSleep: woke,
      gpioChanged: this.getPinDriveSig() !== prevSig,
      uartEmitted: this.uartTxDelta,
      brownOutTriggered: false,
    };
  }

  stepCycles(cyclesCount: number): McuExecutionOutcome {
    this.changedRegs.clear();
    this.changedRamAddrs.clear();
    this.changedMmio.clear();
    this.uartTxDelta = '';

    if (this.brownOut || this.halted || cyclesCount <= 0) {
      return {
        wokeFromSleep: false,
        gpioChanged: false,
        uartEmitted: '',
        brownOutTriggered: this.brownOut,
      };
    }

    const prevSig = this.getPinDriveSig();
    let wokeAny = false;

    if (this.sleeping) {
      // Fast-forward sleeping cycles directly!
      this.cycles += cyclesCount;
      wokeAny = this.tickPeripherals(cyclesCount);
    } else {
      const cap = Math.min(cyclesCount, 25000);
      for (let i = 0; i < cap; i++) {
        if (this.sleeping) {
          const rem = cap - i;
          this.cycles += rem;
          if (this.tickPeripherals(rem)) wokeAny = true;
          break;
        }
        const out = this.stepInstruction(false);
        if (out.wokeFromSleep) wokeAny = true;
        if (this.halted) break;
      }
    }

    return {
      wokeFromSleep: wokeAny,
      gpioChanged: this.getPinDriveSig() !== prevSig,
      uartEmitted: this.uartTxDelta,
      brownOutTriggered: false,
    };
  }

  getPinTargets(failedPins?: Set<string>): McuPinTarget[] {
    const out: McuPinTarget[] = [];
    for (let i = 0; i < 8; i++) {
      const pinId = `p${i}`;
      if (this.brownOut || failedPins?.has(pinId)) {
        out.push({ pinId, mode: 'hiz', instantHigh: false });
        continue;
      }
      if (i === 2 && (this.pwmEn & 0x01)) {
        const duty = this.pwmDuty[0] / 255;
        const inst = this.pwmPhase < this.pwmDuty[0];
        out.push({ pinId, mode: 'pwm', duty, instantHigh: inst });
        continue;
      }
      if (i === 3 && (this.pwmEn & 0x02)) {
        const duty = this.pwmDuty[1] / 255;
        const inst = this.pwmPhase < this.pwmDuty[1];
        out.push({ pinId, mode: 'pwm', duty, instantHigh: inst });
        continue;
      }
      if ((this.gpioDir >>> i) & 1) {
        const high = Boolean((this.gpioOut >>> i) & 1);
        out.push({ pinId, mode: high ? 'high' : 'low', instantHigh: high });
      } else {
        out.push({ pinId, mode: 'hiz', instantHigh: false });
      }
    }
    const txHigh = this.uartTxHoldCycles === 0 || (this.uartTxHoldCycles & 1) === 0;
    out.push({
      pinId: 'tx',
      mode: this.brownOut || failedPins?.has('tx') ? 'hiz' : txHigh ? 'high' : 'low',
      instantHigh: txHigh,
    });
    return out;
  }

  getSnapshot(): McuSnapshot {
    const registers: McuRegisterEntry[] = [];
    for (let i = 0; i < 32; i++) {
      registers.push({
        name: `x${i}`,
        alias: RV32I_ABI_NAMES[i],
        value: this.regs[i] >>> 0,
        widthBits: 32,
        changed: this.changedRegs.has(i),
      });
    }

    const mmioEntries = [
      { label: 'GPIO_DIR', addr: 0x40000000, value: this.gpioDir },
      { label: 'GPIO_OUT', addr: 0x40000004, value: this.gpioOut },
      { label: 'GPIO_IN', addr: 0x40000008, value: this.gpioIn },
      { label: 'PWM_EN', addr: 0x40000010, value: this.pwmEn },
      { label: 'PWM0_DUTY', addr: 0x40000014, value: this.pwmDuty[0] },
      { label: 'PWM1_DUTY', addr: 0x40000018, value: this.pwmDuty[1] },
      { label: 'ADC_CH0', addr: 0x40000028, value: this.adcRaw[0] },
      { label: 'ADC_CH1', addr: 0x4000002c, value: this.adcRaw[1] },
      { label: 'TMR_CTRL', addr: 0x40000040, value: this.tmrCtrl },
      { label: 'TMR_CNT', addr: 0x40000044, value: this.tmrCnt >>> 0 },
      { label: 'TMR_CMP', addr: 0x40000048, value: this.tmrCmp >>> 0 },
      { label: 'IRQ_EN', addr: 0x40000050, value: this.irqEn },
      { label: 'IRQ_PEND', addr: 0x40000054, value: this.irqPend },
    ].map((e) => ({ ...e, changed: this.changedMmio.has(e.addr) }));

    return {
      arch: 'rv32i',
      pc: this.pc >>> 0,
      cycles: this.cycles,
      currentLine: this.addrToLine[this.pc] ?? 0,
      halted: this.halted,
      sleeping: this.sleeping,
      brownOut: this.brownOut,
      vccVoltage: this.vccVoltage,
      registers,
      flags: [
        { name: 'Z', value: this.flagZ },
        { name: 'N', value: this.flagN },
        { name: 'C', value: this.flagC },
        { name: 'ISR', value: this.inIsr },
        { name: 'SLEEP', value: this.sleeping },
        { name: 'BOR', value: this.brownOut },
      ],
      gpioDir: this.gpioDir,
      gpioOut: this.gpioOut,
      gpioIn: this.gpioIn,
      pwmEnabled: this.pwmEn,
      pwmDuty: [this.pwmDuty[0], this.pwmDuty[1]],
      adcRaw: [this.adcRaw[0], this.adcRaw[1]],
      timerCount: this.tmrCnt >>> 0,
      irqPending: this.irqPend,
      uartTxText: this.uartTxLog,
      romPreview: this.rom.slice(0, 512),
      ramPreview: this.ram.slice(0, 256),
      sfrOrMmioPreview: mmioEntries,
      changedRamAddrs: Array.from(this.changedRamAddrs),
      codeSizeBytes: this.codeSizeBytes,
      trace: this.getTraceEntries(),
    };
  }

  getTraceEntries(): McuTraceEntry[] {
    const n = this.traceBuf.length;
    if (n === 0) return [];
    const out: McuTraceEntry[] = [];
    const start = n < this.traceCapacity ? 0 : this.traceWriteIdx;
    for (let i = 0; i < n; i++) {
      const rec = this.traceBuf[(start + i) % n];
      out.push(decodeRv32iTraceEntry(rec.seq, rec.pc, rec.instr, rec.nextPc, rec.memCode, this.addrToLine[rec.pc] ?? 0));
    }
    return out;
  }
}

function regName(r: number): string {
  return RV32I_ABI_NAMES[r] ?? `x${r}`;
}

function decodeRv32iTraceEntry(
  seq: number,
  pc: number,
  instr: number,
  nextPc: number,
  memCode: number,
  line: number
): McuTraceEntry {
  const opcode = instr & 0x7f;
  const rd = (instr >>> 7) & 0x1f;
  const funct3 = (instr >>> 12) & 0x7;
  const rs1 = (instr >>> 15) & 0x1f;
  const rs2 = (instr >>> 20) & 0x1f;
  const funct7 = (instr >>> 25) & 0x7f;

  const immI = instr >> 20;
  const immS = ((instr >> 25) << 5) | ((instr >>> 7) & 0x1f);
  const immB =
    ((instr >> 31) << 12) |
    (((instr >>> 7) & 1) << 11) |
    (((instr >>> 25) & 0x3f) << 5) |
    (((instr >>> 8) & 0xf) << 1);
  const immU = (instr >>> 12) & 0xfffff;
  const immJ =
    ((instr >> 31) << 20) |
    (((instr >>> 12) & 0xff) << 12) |
    (((instr >>> 20) & 1) << 11) |
    (((instr >>> 21) & 0x3ff) << 1);

  let mnemonic = `WORD 0x${instr.toString(16).padStart(8, '0').toUpperCase()}`;
  let outRd = 0;
  let outRs1 = -1;
  let outRs2 = -1;
  let isLoad = false;
  let isStore = false;
  let isBranch = false;
  let isJump = false;
  let branchTaken = false;
  let aluActive = false;

  switch (opcode) {
    case 0x37:
      mnemonic = `LUI ${regName(rd)}, 0x${immU.toString(16).toUpperCase()}`;
      outRd = rd;
      aluActive = true;
      break;
    case 0x17:
      mnemonic = `AUIPC ${regName(rd)}, 0x${immU.toString(16).toUpperCase()}`;
      outRd = rd;
      aluActive = true;
      break;
    case 0x6f:
      mnemonic = rd === 0 ? `J 0x${((pc + immJ) >>> 0).toString(16).toUpperCase()}` : `JAL ${regName(rd)}, 0x${((pc + immJ) >>> 0).toString(16).toUpperCase()}`;
      outRd = rd;
      isJump = true;
      branchTaken = true;
      break;
    case 0x67:
      mnemonic = `JALR ${regName(rd)}, ${immI}(${regName(rs1)})`;
      outRd = rd;
      outRs1 = rs1;
      isJump = true;
      branchTaken = true;
      aluActive = true;
      break;
    case 0x63: {
      const bNames: Record<number, string> = { 0: 'BEQ', 1: 'BNE', 4: 'BLT', 5: 'BGE', 6: 'BLTU', 7: 'BGEU' };
      const target = (pc + immB) >>> 0;
      mnemonic = `${bNames[funct3] ?? 'BR'} ${regName(rs1)}, ${regName(rs2)}, 0x${target.toString(16).toUpperCase()}`;
      outRs1 = rs1;
      outRs2 = rs2;
      isBranch = true;
      branchTaken = nextPc !== ((pc + 4) >>> 0);
      aluActive = true;
      break;
    }
    case 0x03: {
      const lNames: Record<number, string> = { 0: 'LB', 1: 'LH', 2: 'LW', 4: 'LBU', 5: 'LHU' };
      mnemonic = `${lNames[funct3] ?? 'LD'} ${regName(rd)}, ${immI}(${regName(rs1)})`;
      outRd = rd;
      outRs1 = rs1;
      isLoad = true;
      aluActive = true;
      break;
    }
    case 0x23: {
      const sNames: Record<number, string> = { 0: 'SB', 1: 'SH', 2: 'SW' };
      mnemonic = `${sNames[funct3] ?? 'ST'} ${regName(rs2)}, ${immS}(${regName(rs1)})`;
      outRs1 = rs1;
      outRs2 = rs2;
      isStore = true;
      aluActive = true;
      break;
    }
    case 0x13: {
      if (instr === 0x00000013) {
        mnemonic = 'NOP';
      } else {
        const shamt = immI & 0x1f;
        const iNames: Record<number, string> = {
          0: 'ADDI',
          1: 'SLLI',
          2: 'SLTI',
          3: 'SLTIU',
          4: 'XORI',
          5: instr & 0x40000000 ? 'SRAI' : 'SRLI',
          6: 'ORI',
          7: 'ANDI',
        };
        const opName = iNames[funct3] ?? 'ALUI';
        const val = funct3 === 1 || funct3 === 5 ? shamt : immI;
        mnemonic = `${opName} ${regName(rd)}, ${regName(rs1)}, ${val}`;
        outRd = rd;
        outRs1 = rs1;
        aluActive = true;
      }
      break;
    }
    case 0x33: {
      let opName = 'ALU';
      if (funct3 === 0) opName = funct7 === 0x20 ? 'SUB' : 'ADD';
      else if (funct3 === 1) opName = 'SLL';
      else if (funct3 === 2) opName = 'SLT';
      else if (funct3 === 3) opName = 'SLTU';
      else if (funct3 === 4) opName = 'XOR';
      else if (funct3 === 5) opName = funct7 === 0x20 ? 'SRA' : 'SRL';
      else if (funct3 === 6) opName = 'OR';
      else if (funct3 === 7) opName = 'AND';
      mnemonic = `${opName} ${regName(rd)}, ${regName(rs1)}, ${regName(rs2)}`;
      outRd = rd;
      outRs1 = rs1;
      outRs2 = rs2;
      aluActive = true;
      break;
    }
    case 0x73:
      if (instr === 0x10500073) mnemonic = 'WFI';
      else if (instr === 0x30200073) {
        mnemonic = 'MRET';
        isJump = true;
        branchTaken = true;
      } else if (instr === 0x00100073) mnemonic = 'EBREAK';
      else if (instr === 0x00000073) mnemonic = 'ECALL';
      break;
  }

  const memAccess: McuTraceEntry['memAccess'] =
    memCode === 1 ? 'ram_r' : memCode === 2 ? 'ram_w' : memCode === 3 ? 'mmio_r' : memCode === 4 ? 'mmio_w' : 'none';

  return {
    seq,
    pc,
    line,
    hex: instr.toString(16).padStart(8, '0').toUpperCase(),
    mnemonic,
    bytes: 4,
    baseCycles: 1,
    opcode,
    rd: outRd,
    rs1: outRs1,
    rs2: outRs2,
    isLoad,
    isStore,
    isBranch,
    isJump,
    branchTaken,
    memAccess,
    aluActive,
    regWriteActive: outRd > 0,
  };
}
