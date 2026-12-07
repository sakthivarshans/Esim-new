import { MCS51_SFR_MAP } from './mcs51Assembler';
import type {
  AssembleResult,
  McuExecutionOutcome,
  McuPinTarget,
  McuRegisterEntry,
  McuSnapshot,
  McuTraceEntry,
} from './types';

export const MCS51_ROM_SIZE = 4096;
export const MCS51_RAM_SIZE = 128;

export class Mcs51Core {
  rom = new Uint8Array(MCS51_ROM_SIZE);
  ram = new Uint8Array(MCS51_RAM_SIZE);
  sfr = new Uint8Array(128); // 0x80..0xFF -> index addr - 0x80
  pc = 0;
  cycles = 0;
  halted = false;
  sleeping = false;
  brownOut = false;
  vccVoltage = 5.0;

  p1Dir = 0;
  p1DirExplicit = false;
  p1In = 0;
  prevInt0Pin = false;

  pwmPhase = 0;
  adcRaw: [number, number] = [0, 0];

  uartTxLog = '';
  uartTxDelta = '';
  uartRxQueue: number[] = [];
  uartTxHoldCycles = 0;

  inIsrLevel = 0; // 0 = normal, 1 = inside ISR

  addrToLine: Record<number, number> = {};
  codeSizeBytes = 0;
  changedRegs = new Set<string>();
  changedRamAddrs = new Set<number>();
  changedSfrAddrs = new Set<number>();

  traceCapacity = 64;
  private traceSeq = 0;
  private traceBuf: { seq: number; pc: number; op: number; b1: number; b2: number; len: number; cyc: number }[] = [];
  private traceWriteIdx = 0;
  private instFetchCount = 0;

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
    this.sfr.fill(0);
    this.sfr[0x81 - 0x80] = 0x07; // SP
    this.sfr[0x80 - 0x80] = 0xff; // P0
    this.sfr[0x90 - 0x80] = 0xff; // P1
    this.sfr[0xa0 - 0x80] = 0xff; // P2
    this.sfr[0xb0 - 0x80] = 0xff; // P3
    this.sfr[0xc5 - 0x80] = 0x80; // ADCCON ready
    this.pc = 0;
    this.cycles = 0;
    this.halted = false;
    this.sleeping = false;
    this.p1Dir = 0;
    this.p1DirExplicit = false;
    this.prevInt0Pin = false;
    this.pwmPhase = 0;
    this.uartTxLog = '';
    this.uartTxDelta = '';
    this.uartRxQueue = [];
    this.uartTxHoldCycles = 0;
    this.inIsrLevel = 0;
    this.changedRegs.clear();
    this.changedRamAddrs.clear();
    this.changedSfrAddrs.clear();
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
    if (this.uartRxQueue.length > 0) {
      const scon = this.sfr[0x98 - 0x80];
      if ((scon & 0x01) === 0) {
        this.sfr[0x99 - 0x80] = this.uartRxQueue.shift()!;
        this.sfr[0x98 - 0x80] = scon | 0x01; // RI = 1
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
    this.p1In = inMask;
    this.sfr[0x92 - 0x80] = inMask; // P1IN

    // P3.2 mirrors P1.4 (INT0) so standard 8051 EX0/IT0 works
    const int0Now = Boolean(pinInputs[4]);
    const tcon = this.sfr[0x88 - 0x80];
    const it0 = (tcon & 0x01) !== 0; // 1 = falling edge, 0 = rising/high or edge
    if (it0 ? !int0Now && this.prevInt0Pin : int0Now && !this.prevInt0Pin) {
      this.sfr[0x88 - 0x80] = tcon | 0x02; // IE0
    }
    this.prevInt0Pin = int0Now;

    const vRef = Math.max(0.5, vcc);
    this.adcRaw[0] = Math.max(0, Math.min(1023, Math.round((adcVolts[0] / vRef) * 1023)));
    this.adcRaw[1] = Math.max(0, Math.min(1023, Math.round((adcVolts[1] / vRef) * 1023)));
    this.refreshAdcSfrs();

    return prevBor !== this.brownOut;
  }

  private refreshAdcSfrs(): void {
    const ch = this.sfr[0xc5 - 0x80] & 0x01;
    const raw = this.adcRaw[ch];
    this.sfr[0xc7 - 0x80] = (raw >> 2) & 0xff; // ADCH (8-bit 0..255)
    this.sfr[0xc6 - 0x80] = raw & 0x03; // ADCL
  }

  private getAcc(): number {
    return this.sfr[0xe0 - 0x80];
  }

  private setAcc(v: number): void {
    const b = v & 0xff;
    if (this.sfr[0xe0 - 0x80] !== b) {
      this.changedRegs.add('A');
      this.changedSfrAddrs.add(0xe0);
    }
    this.sfr[0xe0 - 0x80] = b;
    // Update Parity (PSW.0)
    let p = 0;
    for (let i = 0; i < 8; i++) p ^= (b >> i) & 1;
    this.sfr[0xd0 - 0x80] = (this.sfr[0xd0 - 0x80] & ~1) | p;
  }

  private getBankOffset(): number {
    const rs = (this.sfr[0xd0 - 0x80] >> 3) & 0x03;
    return rs * 8;
  }

  private readRn(n: number): number {
    return this.ram[this.getBankOffset() + (n & 7)];
  }

  private writeRn(n: number, val: number): void {
    const addr = this.getBankOffset() + (n & 7);
    const b = val & 0xff;
    if (this.ram[addr] !== b) {
      this.changedRamAddrs.add(addr);
      this.changedRegs.add(`R${n}`);
    }
    this.ram[addr] = b;
  }

  private readDirect(addr: number): number {
    const a = addr & 0xff;
    if (a < 0x80) return this.ram[a];
    if (a === 0x90) {
      // Reading P1 returns actual sampled circuit input for input bits, output latch for output bits
      const latch = this.sfr[0x90 - 0x80];
      return (latch & this.p1Dir) | (this.p1In & ~this.p1Dir);
    }
    if (a === 0xc6 || a === 0xc7) {
      this.refreshAdcSfrs();
    }
    if (a === 0x99) {
      const rx = this.sfr[0x99 - 0x80];
      if (this.uartRxQueue.length > 0) {
        this.sfr[0x99 - 0x80] = this.uartRxQueue.shift()!;
      } else {
        this.sfr[0x98 - 0x80] &= ~0x01; // clear RI
      }
      return rx;
    }
    return this.sfr[a - 0x80];
  }

  private writeDirect(addr: number, val: number, fromBitOp = false): void {
    const a = addr & 0xff;
    const b = val & 0xff;
    if (a < 0x80) {
      if (this.ram[a] !== b) this.changedRamAddrs.add(a);
      this.ram[a] = b;
      return;
    }
    if (this.sfr[a - 0x80] !== b) {
      this.changedSfrAddrs.add(a);
      if (a === 0xe0) this.changedRegs.add('A');
      if (a === 0xf0) this.changedRegs.add('B');
      if (a === 0xd0) this.changedRegs.add('PSW');
      if (a === 0x81) this.changedRegs.add('SP');
      if (a === 0x82 || a === 0x83) this.changedRegs.add('DPTR');
    }
    this.sfr[a - 0x80] = b;

    if (a === 0xe0) {
      this.setAcc(b);
    } else if (a === 0x91) {
      this.p1Dir = b;
      this.p1DirExplicit = true;
    } else if (a === 0x90 && !fromBitOp && !this.p1DirExplicit) {
      this.p1Dir = b === 0xff ? 0x00 : 0xff;
    } else if (a === 0xc5) {
      this.sfr[0xc5 - 0x80] = (b & 0x7f) | 0x80;
      this.refreshAdcSfrs();
    } else if (a === 0x99) {
      // SBUF write -> emit UART char + set TI
      const ch = String.fromCharCode(b);
      this.uartTxLog = (this.uartTxLog + ch).slice(-8000);
      this.uartTxDelta += ch;
      this.uartTxHoldCycles = 8;
      this.sfr[0x98 - 0x80] |= 0x02; // TI = 1
    } else if (a === 0x87 && (b & 0x01)) {
      this.sleeping = true;
    }
  }

  private readBit(bitAddr: number): boolean {
    const b = bitAddr & 0xff;
    const bitIdx = b & 0x07;
    if (b < 0x80) {
      const byteAddr = 0x20 + (b >> 3);
      return Boolean((this.ram[byteAddr] >> bitIdx) & 1);
    }
    const sfrAddr = b & 0xf8;
    const val = this.readDirect(sfrAddr);
    return Boolean((val >> bitIdx) & 1);
  }

  private writeBit(bitAddr: number, bitVal: boolean): void {
    const b = bitAddr & 0xff;
    const bitIdx = b & 0x07;
    const mask = 1 << bitIdx;
    if (b < 0x80) {
      const byteAddr = 0x20 + (b >> 3);
      const prev = this.ram[byteAddr];
      const next = bitVal ? prev | mask : prev & ~mask;
      if (prev !== next) this.changedRamAddrs.add(byteAddr);
      this.ram[byteAddr] = next;
      return;
    }
    const sfrAddr = b & 0xf8;
    // Reading latch directly for RMW bit ops on ports!
    const prev = this.sfr[sfrAddr - 0x80];
    const next = bitVal ? prev | mask : prev & ~mask;
    if (sfrAddr === 0x90 && !this.p1DirExplicit) {
      this.p1Dir |= mask;
    }
    this.writeDirect(sfrAddr, next, true);
  }

  private push8(val: number): void {
    const sp = (this.sfr[0x81 - 0x80] + 1) & 0x7f;
    this.sfr[0x81 - 0x80] = sp;
    this.changedRegs.add('SP');
    if (this.ram[sp] !== (val & 0xff)) this.changedRamAddrs.add(sp);
    this.ram[sp] = val & 0xff;
  }

  private pop8(): number {
    const sp = this.sfr[0x81 - 0x80] & 0x7f;
    const val = this.ram[sp];
    this.sfr[0x81 - 0x80] = (sp - 1) & 0x7f;
    this.changedRegs.add('SP');
    return val;
  }

  private fetch8(): number {
    const b = this.pc < MCS51_ROM_SIZE ? this.rom[this.pc] : 0;
    this.pc = (this.pc + 1) & 0x0fff;
    this.instFetchCount++;
    return b;
  }

  private addWithCarry(v1: number, v2: number, carryIn: number): number {
    const sum = (v1 & 0xff) + (v2 & 0xff) + (carryIn ? 1 : 0);
    const ac = ((v1 & 0x0f) + (v2 & 0x0f) + (carryIn ? 1 : 0)) > 0x0f;
    const cy = sum > 0xff;
    const res = sum & 0xff;
    const ov = (((v1 ^ res) & (v2 ^ res)) & 0x80) !== 0;
    let psw = this.sfr[0xd0 - 0x80] & ~0xc4;
    if (cy) psw |= 0x80;
    if (ac) psw |= 0x40;
    if (ov) psw |= 0x04;
    this.sfr[0xd0 - 0x80] = psw;
    this.changedRegs.add('PSW');
    return res;
  }

  private subWithBorrow(v1: number, v2: number, carryIn: number): number {
    const diff = (v1 & 0xff) - (v2 & 0xff) - (carryIn ? 1 : 0);
    const cy = diff < 0;
    const ac = ((v1 & 0x0f) - (v2 & 0x0f) - (carryIn ? 1 : 0)) < 0;
    const res = diff & 0xff;
    const ov = (((v1 ^ v2) & (v1 ^ res)) & 0x80) !== 0;
    let psw = this.sfr[0xd0 - 0x80] & ~0xc4;
    if (cy) psw |= 0x80;
    if (ac) psw |= 0x40;
    if (ov) psw |= 0x04;
    this.sfr[0xd0 - 0x80] = psw;
    this.changedRegs.add('PSW');
    return res;
  }

  private tickPeripherals(cyclesCount: number): boolean {
    let woke = false;

    const pwmcon = this.sfr[0xa1 - 0x80];
    if (pwmcon & 0x03) {
      this.pwmPhase = (this.pwmPhase + cyclesCount) & 0xff;
    }

    if (this.uartTxHoldCycles > 0) {
      this.uartTxHoldCycles = Math.max(0, this.uartTxHoldCycles - cyclesCount);
    }

    // Timer 0 (16-bit Mode 1 or 8-bit auto-reload Mode 2)
    const tcon = this.sfr[0x88 - 0x80];
    if (tcon & 0x10) {
      // TR0 = 1
      const mode = this.sfr[0x89 - 0x80] & 0x03;
      if (mode === 2) {
        let tl0 = this.sfr[0x8a - 0x80] + cyclesCount;
        const th0 = this.sfr[0x8c - 0x80];
        if (tl0 >= 256) {
          const period = Math.max(1, 256 - th0);
          tl0 = th0 + ((tl0 - 256) % period);
          this.sfr[0x88 - 0x80] |= 0x20; // TF0
        }
        this.sfr[0x8a - 0x80] = tl0 & 0xff;
      } else {
        const cur16 = (this.sfr[0x8c - 0x80] << 8) | this.sfr[0x8a - 0x80];
        const nxt = cur16 + cyclesCount;
        if (nxt >= 65536) {
          this.sfr[0x88 - 0x80] |= 0x20; // TF0
        }
        const wrapped = nxt & 0xffff;
        this.sfr[0x8c - 0x80] = (wrapped >> 8) & 0xff;
        this.sfr[0x8a - 0x80] = wrapped & 0xff;
      }
    }

    // Check enabled interrupts (IE: EA=0x80, ET0=0x02, EX0=0x01, ES=0x10)
    const ie = this.sfr[0xa8 - 0x80];
    if ((ie & 0x80) && this.inIsrLevel === 0) {
      const tconNow = this.sfr[0x88 - 0x80];
      const sconNow = this.sfr[0x98 - 0x80];
      let vec = -1;
      if ((ie & 0x01) && (tconNow & 0x02)) {
        this.sfr[0x88 - 0x80] &= ~0x02;
        vec = 0x0003;
      } else if ((ie & 0x02) && (tconNow & 0x20)) {
        this.sfr[0x88 - 0x80] &= ~0x20;
        vec = 0x000b;
      } else if ((ie & 0x10) && (sconNow & 0x03)) {
        vec = 0x0023;
      }
      if (vec >= 0) {
        if (this.sleeping) {
          this.sleeping = false;
          this.sfr[0x87 - 0x80] &= ~0x01;
          woke = true;
        }
        this.push8(this.pc & 0xff);
        this.push8((this.pc >> 8) & 0xff);
        this.pc = vec;
        this.inIsrLevel = 1;
      }
    }

    return woke;
  }

  private getPinDriveSig(): number {
    let sig = 0;
    const p1Latch = this.sfr[0x90 - 0x80];
    const pwmcon = this.sfr[0xa1 - 0x80];
    const pwm0 = this.sfr[0xa2 - 0x80];
    const pwm1 = this.sfr[0xa3 - 0x80];
    for (let i = 0; i < 8; i++) {
      let stateBits = 0;
      if (this.brownOut) {
        stateBits = 0;
      } else if (i === 2 && (pwmcon & 0x01)) {
        stateBits = this.pwmPhase < pwm0 ? 2 : 1;
      } else if (i === 3 && (pwmcon & 0x02)) {
        stateBits = this.pwmPhase < pwm1 ? 2 : 1;
      } else if ((this.p1Dir >> i) & 1) {
        stateBits = ((p1Latch >> i) & 1) ? 2 : 1;
      }
      sig |= stateBits << (i * 2);
    }
    const txHigh = this.uartTxHoldCycles === 0 || (this.uartTxHoldCycles & 1) === 0;
    sig |= (txHigh ? 1 : 0) << 16;
    return sig;
  }

  stepInstruction(clearDelta = true): McuExecutionOutcome {
    if (clearDelta) {
      this.changedRegs.clear();
      this.changedRamAddrs.clear();
      this.changedSfrAddrs.clear();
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

    const execPc = this.pc & 0x0fff;
    this.instFetchCount = 0;
    const b1 = this.rom[(execPc + 1) & 0x0fff];
    const b2 = this.rom[(execPc + 2) & 0x0fff];
    const op = this.fetch8();
    const cyIn = (this.sfr[0xd0 - 0x80] >> 7) & 1;
    let cyc = 1;

    if ((op & 0x1f) === 0x01) {
      // AJMP
      const lo = this.fetch8();
      this.pc = (this.pc & 0xf800) | ((op & 0xe0) << 3) | lo;
      cyc = 2;
    } else if ((op & 0x1f) === 0x11) {
      // ACALL
      const lo = this.fetch8();
      this.push8(this.pc & 0xff);
      this.push8((this.pc >> 8) & 0xff);
      this.pc = (this.pc & 0xf800) | ((op & 0xe0) << 3) | lo;
      cyc = 2;
    } else if (op >= 0x08 && op <= 0x0f) {
      this.writeRn(op & 7, (this.readRn(op & 7) + 1) & 0xff);
    } else if (op >= 0x18 && op <= 0x1f) {
      this.writeRn(op & 7, (this.readRn(op & 7) - 1) & 0xff);
    } else if (op >= 0x28 && op <= 0x2f) {
      this.setAcc(this.addWithCarry(this.getAcc(), this.readRn(op & 7), 0));
    } else if (op >= 0x38 && op <= 0x3f) {
      this.setAcc(this.addWithCarry(this.getAcc(), this.readRn(op & 7), cyIn));
    } else if (op >= 0x48 && op <= 0x4f) {
      this.setAcc(this.getAcc() | this.readRn(op & 7));
    } else if (op >= 0x58 && op <= 0x5f) {
      this.setAcc(this.getAcc() & this.readRn(op & 7));
    } else if (op >= 0x68 && op <= 0x6f) {
      this.setAcc(this.getAcc() ^ this.readRn(op & 7));
    } else if (op >= 0x78 && op <= 0x7f) {
      this.writeRn(op & 7, this.fetch8());
    } else if (op >= 0x88 && op <= 0x8f) {
      const d = this.fetch8();
      this.writeDirect(d, this.readRn(op & 7));
      cyc = 2;
    } else if (op >= 0x98 && op <= 0x9f) {
      this.setAcc(this.subWithBorrow(this.getAcc(), this.readRn(op & 7), cyIn));
    } else if (op >= 0xa8 && op <= 0xaf) {
      this.writeRn(op & 7, this.readDirect(this.fetch8()));
      cyc = 2;
    } else if (op >= 0xb8 && op <= 0xbf) {
      const n = op & 7;
      const imm = this.fetch8();
      const rel = (this.fetch8() << 24) >> 24;
      const rnVal = this.readRn(n);
      this.writeBit(0xd7, rnVal < imm);
      if (rnVal !== imm) this.pc = (this.pc + rel) & 0x0fff;
      cyc = 2;
    } else if (op >= 0xc8 && op <= 0xcf) {
      const n = op & 7;
      const tmp = this.getAcc();
      this.setAcc(this.readRn(n));
      this.writeRn(n, tmp);
    } else if (op >= 0xd8 && op <= 0xdf) {
      const n = op & 7;
      const rel = (this.fetch8() << 24) >> 24;
      const v = (this.readRn(n) - 1) & 0xff;
      this.writeRn(n, v);
      if (v !== 0) this.pc = (this.pc + rel) & 0x0fff;
      cyc = 2;
    } else if (op >= 0xe8 && op <= 0xef) {
      this.setAcc(this.readRn(op & 7));
    } else if (op >= 0xf8 && op <= 0xff) {
      this.writeRn(op & 7, this.getAcc());
    } else {
      switch (op) {
        case 0x00: break; // NOP
        case 0x02: { // LJMP
          const hi = this.fetch8();
          const lo = this.fetch8();
          this.pc = ((hi << 8) | lo) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x12: { // LCALL
          const hi = this.fetch8();
          const lo = this.fetch8();
          this.push8(this.pc & 0xff);
          this.push8((this.pc >> 8) & 0xff);
          this.pc = ((hi << 8) | lo) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x22: { // RET
          const hi = this.pop8();
          const lo = this.pop8();
          this.pc = ((hi << 8) | lo) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x32: { // RETI
          const hi = this.pop8();
          const lo = this.pop8();
          this.pc = ((hi << 8) | lo) & 0x0fff;
          this.inIsrLevel = 0;
          cyc = 2;
          break;
        }
        case 0x03: { // RR A
          const a = this.getAcc();
          this.setAcc(((a >> 1) | ((a & 1) << 7)) & 0xff);
          break;
        }
        case 0x13: { // RRC A
          const a = this.getAcc();
          this.writeBit(0xd7, Boolean(a & 1));
          this.setAcc(((a >> 1) | (cyIn << 7)) & 0xff);
          break;
        }
        case 0x23: { // RL A
          const a = this.getAcc();
          this.setAcc(((a << 1) | ((a >> 7) & 1)) & 0xff);
          break;
        }
        case 0x33: { // RLC A
          const a = this.getAcc();
          this.writeBit(0xd7, Boolean(a & 0x80));
          this.setAcc(((a << 1) | cyIn) & 0xff);
          break;
        }
        case 0x04: this.setAcc((this.getAcc() + 1) & 0xff); break;
        case 0x14: this.setAcc((this.getAcc() - 1) & 0xff); break;
        case 0x05: {
          const d = this.fetch8();
          this.writeDirect(d, (this.readDirect(d) + 1) & 0xff);
          break;
        }
        case 0x15: {
          const d = this.fetch8();
          this.writeDirect(d, (this.readDirect(d) - 1) & 0xff);
          break;
        }
        case 0x06:
        case 0x07: {
          const addr = this.readRn(op & 1) & 0x7f;
          const v = (this.ram[addr] + 1) & 0xff;
          this.ram[addr] = v;
          this.changedRamAddrs.add(addr);
          break;
        }
        case 0x16:
        case 0x17: {
          const addr = this.readRn(op & 1) & 0x7f;
          const v = (this.ram[addr] - 1) & 0xff;
          this.ram[addr] = v;
          this.changedRamAddrs.add(addr);
          break;
        }
        case 0x10: { // JBC
          const b = this.fetch8();
          const rel = (this.fetch8() << 24) >> 24;
          if (this.readBit(b)) {
            this.writeBit(b, false);
            this.pc = (this.pc + rel) & 0x0fff;
          }
          cyc = 2;
          break;
        }
        case 0x20: { // JB
          const b = this.fetch8();
          const rel = (this.fetch8() << 24) >> 24;
          if (this.readBit(b)) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x30: { // JNB
          const b = this.fetch8();
          const rel = (this.fetch8() << 24) >> 24;
          if (!this.readBit(b)) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x40: { // JC
          const rel = (this.fetch8() << 24) >> 24;
          if (cyIn) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x50: { // JNC
          const rel = (this.fetch8() << 24) >> 24;
          if (!cyIn) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x60: { // JZ
          const rel = (this.fetch8() << 24) >> 24;
          if (this.getAcc() === 0) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x70: { // JNZ
          const rel = (this.fetch8() << 24) >> 24;
          if (this.getAcc() !== 0) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x80: { // SJMP
          const rel = (this.fetch8() << 24) >> 24;
          this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0x24: this.setAcc(this.addWithCarry(this.getAcc(), this.fetch8(), 0)); break;
        case 0x25: this.setAcc(this.addWithCarry(this.getAcc(), this.readDirect(this.fetch8()), 0)); break;
        case 0x26:
        case 0x27: this.setAcc(this.addWithCarry(this.getAcc(), this.ram[this.readRn(op & 1) & 0x7f], 0)); break;
        case 0x34: this.setAcc(this.addWithCarry(this.getAcc(), this.fetch8(), cyIn)); break;
        case 0x35: this.setAcc(this.addWithCarry(this.getAcc(), this.readDirect(this.fetch8()), cyIn)); break;
        case 0x36:
        case 0x37: this.setAcc(this.addWithCarry(this.getAcc(), this.ram[this.readRn(op & 1) & 0x7f], cyIn)); break;
        case 0x94: this.setAcc(this.subWithBorrow(this.getAcc(), this.fetch8(), cyIn)); break;
        case 0x95: this.setAcc(this.subWithBorrow(this.getAcc(), this.readDirect(this.fetch8()), cyIn)); break;
        case 0x96:
        case 0x97: this.setAcc(this.subWithBorrow(this.getAcc(), this.ram[this.readRn(op & 1) & 0x7f], cyIn)); break;
        case 0x42: { const d = this.fetch8(); this.writeDirect(d, this.readDirect(d) | this.getAcc()); break; }
        case 0x43: { const d = this.fetch8(); this.writeDirect(d, this.readDirect(d) | this.fetch8()); cyc = 2; break; }
        case 0x44: this.setAcc(this.getAcc() | this.fetch8()); break;
        case 0x45: this.setAcc(this.getAcc() | this.readDirect(this.fetch8())); break;
        case 0x46:
        case 0x47: this.setAcc(this.getAcc() | this.ram[this.readRn(op & 1) & 0x7f]); break;
        case 0x52: { const d = this.fetch8(); this.writeDirect(d, this.readDirect(d) & this.getAcc()); break; }
        case 0x53: { const d = this.fetch8(); this.writeDirect(d, this.readDirect(d) & this.fetch8()); cyc = 2; break; }
        case 0x54: this.setAcc(this.getAcc() & this.fetch8()); break;
        case 0x55: this.setAcc(this.getAcc() & this.readDirect(this.fetch8())); break;
        case 0x56:
        case 0x57: this.setAcc(this.getAcc() & this.ram[this.readRn(op & 1) & 0x7f]); break;
        case 0x62: { const d = this.fetch8(); this.writeDirect(d, this.readDirect(d) ^ this.getAcc()); break; }
        case 0x63: { const d = this.fetch8(); this.writeDirect(d, this.readDirect(d) ^ this.fetch8()); cyc = 2; break; }
        case 0x64: this.setAcc(this.getAcc() ^ this.fetch8()); break;
        case 0x65: this.setAcc(this.getAcc() ^ this.readDirect(this.fetch8())); break;
        case 0x66:
        case 0x67: this.setAcc(this.getAcc() ^ this.ram[this.readRn(op & 1) & 0x7f]); break;
        case 0x72: this.writeBit(0xd7, Boolean(cyIn) || this.readBit(this.fetch8())); cyc = 2; break;
        case 0xa0: this.writeBit(0xd7, Boolean(cyIn) || !this.readBit(this.fetch8())); cyc = 2; break;
        case 0x82: this.writeBit(0xd7, Boolean(cyIn) && this.readBit(this.fetch8())); cyc = 2; break;
        case 0xb0: this.writeBit(0xd7, Boolean(cyIn) && !this.readBit(this.fetch8())); cyc = 2; break;
        case 0x74: this.setAcc(this.fetch8()); break;
        case 0x75: { const d = this.fetch8(); this.writeDirect(d, this.fetch8()); cyc = 2; break; }
        case 0x76:
        case 0x77: {
          const addr = this.readRn(op & 1) & 0x7f;
          this.ram[addr] = this.fetch8();
          this.changedRamAddrs.add(addr);
          break;
        }
        case 0x83: { // MOVC A, @A+PC
          const idx = (this.pc + this.getAcc()) & 0x0fff;
          this.setAcc(this.rom[idx]);
          cyc = 2;
          break;
        }
        case 0x93: { // MOVC A, @A+DPTR
          const dptr = (this.sfr[0x83 - 0x80] << 8) | this.sfr[0x82 - 0x80];
          this.setAcc(this.rom[(dptr + this.getAcc()) & 0x0fff]);
          cyc = 2;
          break;
        }
        case 0x84: { // DIV AB
          const a = this.getAcc();
          const b = this.sfr[0xf0 - 0x80];
          this.writeBit(0xd7, false);
          if (b === 0) {
            this.writeBit(0xd2, true); // OV
          } else {
            this.writeBit(0xd2, false);
            this.setAcc(Math.floor(a / b));
            this.writeDirect(0xf0, a % b);
          }
          cyc = 4;
          break;
        }
        case 0xa4: { // MUL AB
          const prod = this.getAcc() * this.sfr[0xf0 - 0x80];
          this.setAcc(prod & 0xff);
          this.writeDirect(0xf0, (prod >> 8) & 0xff);
          this.writeBit(0xd7, false);
          this.writeBit(0xd2, prod > 0xff);
          cyc = 4;
          break;
        }
        case 0x85: { // MOV dst, src (opcode 85, src, dst)
          const src = this.fetch8();
          const dst = this.fetch8();
          this.writeDirect(dst, this.readDirect(src));
          cyc = 2;
          break;
        }
        case 0x86:
        case 0x87: {
          const d = this.fetch8();
          this.writeDirect(d, this.ram[this.readRn(op & 1) & 0x7f]);
          cyc = 2;
          break;
        }
        case 0x90: { // MOV DPTR, #imm16
          this.writeDirect(0x83, this.fetch8());
          this.writeDirect(0x82, this.fetch8());
          cyc = 2;
          break;
        }
        case 0xa3: { // INC DPTR
          const dptr = (((this.sfr[0x83 - 0x80] << 8) | this.sfr[0x82 - 0x80]) + 1) & 0xffff;
          this.writeDirect(0x83, (dptr >> 8) & 0xff);
          this.writeDirect(0x82, dptr & 0xff);
          cyc = 2;
          break;
        }
        case 0x92: this.writeBit(this.fetch8(), Boolean(cyIn)); cyc = 2; break;
        case 0xa2: this.writeBit(0xd7, this.readBit(this.fetch8())); break;
        case 0xa6:
        case 0xa7: {
          const addr = this.readRn(op & 1) & 0x7f;
          const v = this.readDirect(this.fetch8());
          this.ram[addr] = v;
          this.changedRamAddrs.add(addr);
          cyc = 2;
          break;
        }
        case 0xb2: { const b = this.fetch8(); this.writeBit(b, !this.readBit(b)); break; }
        case 0xb3: this.writeBit(0xd7, !cyIn); break;
        case 0xc2: this.writeBit(this.fetch8(), false); break;
        case 0xc3: this.writeBit(0xd7, false); break;
        case 0xd2: this.writeBit(this.fetch8(), true); break;
        case 0xd3: this.writeBit(0xd7, true); break;
        case 0xb4: { // CJNE A, #imm, rel
          const imm = this.fetch8();
          const rel = (this.fetch8() << 24) >> 24;
          const a = this.getAcc();
          this.writeBit(0xd7, a < imm);
          if (a !== imm) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0xb5: { // CJNE A, direct, rel
          const v = this.readDirect(this.fetch8());
          const rel = (this.fetch8() << 24) >> 24;
          const a = this.getAcc();
          this.writeBit(0xd7, a < v);
          if (a !== v) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0xb6:
        case 0xb7: {
          const imm = this.fetch8();
          const rel = (this.fetch8() << 24) >> 24;
          const v = this.ram[this.readRn(op & 1) & 0x7f];
          this.writeBit(0xd7, v < imm);
          if (v !== imm) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0xc0: this.push8(this.readDirect(this.fetch8())); cyc = 2; break;
        case 0xd0: this.writeDirect(this.fetch8(), this.pop8()); cyc = 2; break;
        case 0xc4: { // SWAP A
          const a = this.getAcc();
          this.setAcc(((a & 0x0f) << 4) | ((a & 0xf0) >> 4));
          break;
        }
        case 0xc5: { // XCH A, direct
          const d = this.fetch8();
          const tmp = this.getAcc();
          this.setAcc(this.readDirect(d));
          this.writeDirect(d, tmp);
          break;
        }
        case 0xc6:
        case 0xc7: {
          const addr = this.readRn(op & 1) & 0x7f;
          const tmp = this.getAcc();
          this.setAcc(this.ram[addr]);
          this.ram[addr] = tmp;
          this.changedRamAddrs.add(addr);
          break;
        }
        case 0xd4: { // DA A
          let a = this.getAcc();
          const ac = (this.sfr[0xd0 - 0x80] >> 6) & 1;
          let cy = Boolean(cyIn);
          if ((a & 0x0f) > 9 || ac) {
            a += 0x06;
            if (a > 0xff) cy = true;
            a &= 0xff;
          }
          if ((a >> 4) > 9 || cy) {
            a += 0x60;
            if (a > 0xff) cy = true;
            a &= 0xff;
          }
          this.setAcc(a);
          this.writeBit(0xd7, cy);
          break;
        }
        case 0xd5: { // DJNZ direct, rel
          const d = this.fetch8();
          const rel = (this.fetch8() << 24) >> 24;
          const v = (this.readDirect(d) - 1) & 0xff;
          this.writeDirect(d, v);
          if (v !== 0) this.pc = (this.pc + rel) & 0x0fff;
          cyc = 2;
          break;
        }
        case 0xe4: this.setAcc(0); break;
        case 0xf4: this.setAcc((~this.getAcc()) & 0xff); break;
        case 0xe5: this.setAcc(this.readDirect(this.fetch8())); break;
        case 0xe6:
        case 0xe7: this.setAcc(this.ram[this.readRn(op & 1) & 0x7f]); break;
        case 0xf5: this.writeDirect(this.fetch8(), this.getAcc()); break;
        case 0xf6:
        case 0xf7: {
          const addr = this.readRn(op & 1) & 0x7f;
          this.ram[addr] = this.getAcc();
          this.changedRamAddrs.add(addr);
          break;
        }
        default:
          break;
      }
    }

    this.cycles += cyc;

    const cap = Math.max(16, this.traceCapacity);
    const rec = {
      seq: ++this.traceSeq,
      pc: execPc,
      op,
      b1,
      b2,
      len: Math.max(1, this.instFetchCount),
      cyc,
    };
    if (this.traceBuf.length < cap) {
      this.traceBuf.push(rec);
    } else {
      this.traceBuf[this.traceWriteIdx] = rec;
      this.traceWriteIdx = (this.traceWriteIdx + 1) % cap;
    }

    const woke = this.tickPeripherals(cyc);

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
    this.changedSfrAddrs.clear();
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
      this.cycles += cyclesCount;
      wokeAny = this.tickPeripherals(cyclesCount);
    } else {
      let spent = 0;
      const cap = Math.min(cyclesCount, 25000);
      while (spent < cap) {
        if (this.sleeping) {
          const rem = cap - spent;
          this.cycles += rem;
          if (this.tickPeripherals(rem)) wokeAny = true;
          break;
        }
        const before = this.cycles;
        const out = this.stepInstruction(false);
        spent += Math.max(1, this.cycles - before);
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
    const p1Latch = this.sfr[0x90 - 0x80];
    const pwmcon = this.sfr[0xa1 - 0x80];
    const pwm0 = this.sfr[0xa2 - 0x80];
    const pwm1 = this.sfr[0xa3 - 0x80];

    for (let i = 0; i < 8; i++) {
      const pinId = `p${i}`;
      if (this.brownOut || failedPins?.has(pinId)) {
        out.push({ pinId, mode: 'hiz', instantHigh: false });
        continue;
      }
      if (i === 2 && (pwmcon & 0x01)) {
        out.push({
          pinId,
          mode: 'pwm',
          duty: pwm0 / 255,
          instantHigh: this.pwmPhase < pwm0,
        });
        continue;
      }
      if (i === 3 && (pwmcon & 0x02)) {
        out.push({
          pinId,
          mode: 'pwm',
          duty: pwm1 / 255,
          instantHigh: this.pwmPhase < pwm1,
        });
        continue;
      }
      if ((this.p1Dir >> i) & 1) {
        const high = Boolean((p1Latch >> i) & 1);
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
    const psw = this.sfr[0xd0 - 0x80];
    const dptr = (this.sfr[0x83 - 0x80] << 8) | this.sfr[0x82 - 0x80];
    const registers: McuRegisterEntry[] = [
      { name: 'A', alias: 'ACC', value: this.getAcc(), widthBits: 8, changed: this.changedRegs.has('A') },
      { name: 'B', alias: '0xF0', value: this.sfr[0xf0 - 0x80], widthBits: 8, changed: this.changedRegs.has('B') },
      { name: 'PSW', alias: '0xD0', value: psw, widthBits: 8, changed: this.changedRegs.has('PSW') },
      { name: 'SP', alias: '0x81', value: this.sfr[0x81 - 0x80], widthBits: 8, changed: this.changedRegs.has('SP') },
      { name: 'DPTR', alias: 'DPH:L', value: dptr, widthBits: 16, changed: this.changedRegs.has('DPTR') },
    ];
    for (let r = 0; r < 8; r++) {
      registers.push({
        name: `R${r}`,
        alias: `B${(psw >> 3) & 3}`,
        value: this.readRn(r),
        widthBits: 8,
        changed: this.changedRegs.has(`R${r}`),
      });
    }

    const sfrEntries = Object.entries(MCS51_SFR_MAP).map(([label, addr]) => {
      const value =
        addr === 0x90
          ? (this.sfr[0x90 - 0x80] & this.p1Dir) | (this.p1In & ~this.p1Dir)
          : this.sfr[addr - 0x80];
      return {
        label,
        addr,
        value,
        changed: this.changedSfrAddrs.has(addr),
      };
    });

    return {
      arch: 'mcs51',
      pc: this.pc & 0x0fff,
      cycles: this.cycles,
      currentLine: this.addrToLine[this.pc] ?? 0,
      halted: this.halted,
      sleeping: this.sleeping,
      brownOut: this.brownOut,
      vccVoltage: this.vccVoltage,
      registers,
      flags: [
        { name: 'CY', value: Boolean(psw & 0x80) },
        { name: 'AC', value: Boolean(psw & 0x40) },
        { name: 'F0', value: Boolean(psw & 0x20) },
        { name: 'OV', value: Boolean(psw & 0x04) },
        { name: 'P', value: Boolean(psw & 0x01) },
        { name: 'SLEEP', value: this.sleeping },
        { name: 'BOR', value: this.brownOut },
      ],
      gpioDir: this.p1Dir,
      gpioOut: this.sfr[0x90 - 0x80],
      gpioIn: this.p1In,
      pwmEnabled: this.sfr[0xa1 - 0x80] & 0x03,
      pwmDuty: [this.sfr[0xa2 - 0x80], this.sfr[0xa3 - 0x80]],
      adcRaw: [this.adcRaw[0], this.adcRaw[1]],
      timerCount: (this.sfr[0x8c - 0x80] << 8) | this.sfr[0x8a - 0x80],
      irqPending: ((this.sfr[0x88 - 0x80] & 0x22) | (this.sfr[0x98 - 0x80] & 0x03)),
      uartTxText: this.uartTxLog,
      romPreview: this.rom.slice(0, 512),
      ramPreview: this.ram.slice(0, 128),
      sfrOrMmioPreview: sfrEntries,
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
      out.push(
        decodeMcs51TraceEntry(
          rec.seq,
          rec.pc,
          rec.op,
          rec.b1,
          rec.b2,
          rec.len,
          rec.cyc,
          this.addrToLine[rec.pc] ?? 0
        )
      );
    }
    return out;
  }
}

const SFR_ADDR_TO_NAME: Record<number, string> = Object.fromEntries(
  Object.entries(MCS51_SFR_MAP).map(([name, addr]) => [addr, name])
);

function fmtDirect(d: number): string {
  return SFR_ADDR_TO_NAME[d] ?? `0x${d.toString(16).padStart(2, '0').toUpperCase()}`;
}

function fmtBit(b: number): string {
  if (b >= 0x80) {
    const sfr = b & 0xf8;
    const bit = b & 7;
    if (sfr === 0x90) return `P1.${bit}`;
    if (sfr === 0xd0 && bit === 7) return 'CY';
    const name = SFR_ADDR_TO_NAME[sfr] ?? `0x${sfr.toString(16).toUpperCase()}`;
    return `${name}.${bit}`;
  }
  return `0x${b.toString(16).padStart(2, '0').toUpperCase()}`;
}

function fmtHex2(v: number): string {
  return `0x${(v & 0xff).toString(16).padStart(2, '0').toUpperCase()}`;
}

function decodeMcs51TraceEntry(
  seq: number,
  pc: number,
  op: number,
  b1: number,
  b2: number,
  len: number,
  cyc: number,
  line: number
): McuTraceEntry {
  const bytesArr = len === 1 ? [op] : len === 2 ? [op, b1] : [op, b1, b2];
  const hex = bytesArr.map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  const rel1 = ((b1 << 24) >> 24);
  const rel2 = ((b2 << 24) >> 24);
  const tgt1 = (pc + len + rel1) & 0x0fff;
  const tgt2 = (pc + len + rel2) & 0x0fff;
  const tgtStr = (a: number) => `0x${a.toString(16).padStart(4, '0').toUpperCase()}`;

  let mnemonic = `OP 0x${op.toString(16).padStart(2, '0').toUpperCase()}`;
  let ciscCategory: McuTraceEntry['ciscCategory'] = 'mov';
  let usesDptr = false;
  let usesRam = false;
  let usesSfr = false;
  let usesBitUnit = false;

  const markDirect = (d: number) => {
    if (d < 0x80) usesRam = true;
    else usesSfr = true;
  };

  if ((op & 0x1f) === 0x01) {
    mnemonic = `AJMP ${tgtStr((pc & 0xf800) | ((op & 0xe0) << 3) | b1)}`;
    ciscCategory = 'branch';
  } else if ((op & 0x1f) === 0x11) {
    mnemonic = `ACALL ${tgtStr((pc & 0xf800) | ((op & 0xe0) << 3) | b1)}`;
    ciscCategory = 'stack';
    usesRam = true;
  } else if (op >= 0x08 && op <= 0x0f) {
    mnemonic = `INC R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0x18 && op <= 0x1f) {
    mnemonic = `DEC R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0x28 && op <= 0x2f) {
    mnemonic = `ADD A, R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0x38 && op <= 0x3f) {
    mnemonic = `ADDC A, R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0x48 && op <= 0x4f) {
    mnemonic = `ORL A, R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0x58 && op <= 0x5f) {
    mnemonic = `ANL A, R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0x68 && op <= 0x6f) {
    mnemonic = `XRL A, R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0x78 && op <= 0x7f) {
    mnemonic = `MOV R${op & 7}, #${fmtHex2(b1)}`;
    ciscCategory = 'mov';
    usesRam = true;
  } else if (op >= 0x88 && op <= 0x8f) {
    mnemonic = `MOV ${fmtDirect(b1)}, R${op & 7}`;
    ciscCategory = 'mov';
    usesRam = true;
    markDirect(b1);
  } else if (op >= 0x98 && op <= 0x9f) {
    mnemonic = `SUBB A, R${op & 7}`;
    ciscCategory = 'alu';
    usesRam = true;
  } else if (op >= 0xa8 && op <= 0xaf) {
    mnemonic = `MOV R${op & 7}, ${fmtDirect(b1)}`;
    ciscCategory = 'mov';
    usesRam = true;
    markDirect(b1);
  } else if (op >= 0xb8 && op <= 0xbf) {
    mnemonic = `CJNE R${op & 7}, #${fmtHex2(b1)}, ${tgtStr(tgt2)}`;
    ciscCategory = 'branch';
    usesRam = true;
  } else if (op >= 0xc8 && op <= 0xcf) {
    mnemonic = `XCH A, R${op & 7}`;
    ciscCategory = 'mov';
    usesRam = true;
  } else if (op >= 0xd8 && op <= 0xdf) {
    mnemonic = `DJNZ R${op & 7}, ${tgtStr(tgt1)}`;
    ciscCategory = 'branch';
    usesRam = true;
  } else if (op >= 0xe8 && op <= 0xef) {
    mnemonic = `MOV A, R${op & 7}`;
    ciscCategory = 'mov';
    usesRam = true;
  } else if (op >= 0xf8 && op <= 0xff) {
    mnemonic = `MOV R${op & 7}, A`;
    ciscCategory = 'mov';
    usesRam = true;
  } else {
    switch (op) {
      case 0x00: mnemonic = 'NOP'; ciscCategory = 'nop'; break;
      case 0x02: mnemonic = `LJMP ${tgtStr((b1 << 8) | b2)}`; ciscCategory = 'branch'; break;
      case 0x12: mnemonic = `LCALL ${tgtStr((b1 << 8) | b2)}`; ciscCategory = 'stack'; usesRam = true; break;
      case 0x22: mnemonic = 'RET'; ciscCategory = 'stack'; usesRam = true; break;
      case 0x32: mnemonic = 'RETI'; ciscCategory = 'stack'; usesRam = true; break;
      case 0x03: mnemonic = 'RR A'; ciscCategory = 'alu'; break;
      case 0x13: mnemonic = 'RRC A'; ciscCategory = 'alu'; usesBitUnit = true; break;
      case 0x23: mnemonic = 'RL A'; ciscCategory = 'alu'; break;
      case 0x33: mnemonic = 'RLC A'; ciscCategory = 'alu'; usesBitUnit = true; break;
      case 0x04: mnemonic = 'INC A'; ciscCategory = 'alu'; break;
      case 0x14: mnemonic = 'DEC A'; ciscCategory = 'alu'; break;
      case 0x05: mnemonic = `INC ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x15: mnemonic = `DEC ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x06: case 0x07: mnemonic = `INC @R${op & 1}`; ciscCategory = 'alu'; usesRam = true; break;
      case 0x16: case 0x17: mnemonic = `DEC @R${op & 1}`; ciscCategory = 'alu'; usesRam = true; break;
      case 0x10: mnemonic = `JBC ${fmtBit(b1)}, ${tgtStr(tgt2)}`; ciscCategory = 'branch'; usesBitUnit = true; usesSfr = b1 >= 0x80; break;
      case 0x20: mnemonic = `JB ${fmtBit(b1)}, ${tgtStr(tgt2)}`; ciscCategory = 'branch'; usesBitUnit = true; usesSfr = b1 >= 0x80; break;
      case 0x30: mnemonic = `JNB ${fmtBit(b1)}, ${tgtStr(tgt2)}`; ciscCategory = 'branch'; usesBitUnit = true; usesSfr = b1 >= 0x80; break;
      case 0x40: mnemonic = `JC ${tgtStr(tgt1)}`; ciscCategory = 'branch'; usesBitUnit = true; break;
      case 0x50: mnemonic = `JNC ${tgtStr(tgt1)}`; ciscCategory = 'branch'; usesBitUnit = true; break;
      case 0x60: mnemonic = `JZ ${tgtStr(tgt1)}`; ciscCategory = 'branch'; break;
      case 0x70: mnemonic = `JNZ ${tgtStr(tgt1)}`; ciscCategory = 'branch'; break;
      case 0x80: mnemonic = `SJMP ${tgtStr(tgt1)}`; ciscCategory = 'branch'; break;
      case 0x24: mnemonic = `ADD A, #${fmtHex2(b1)}`; ciscCategory = 'alu'; break;
      case 0x25: mnemonic = `ADD A, ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x34: mnemonic = `ADDC A, #${fmtHex2(b1)}`; ciscCategory = 'alu'; break;
      case 0x35: mnemonic = `ADDC A, ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x42: mnemonic = `ORL ${fmtDirect(b1)}, A`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x43: mnemonic = `ORL ${fmtDirect(b1)}, #${fmtHex2(b2)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x44: mnemonic = `ORL A, #${fmtHex2(b1)}`; ciscCategory = 'alu'; break;
      case 0x45: mnemonic = `ORL A, ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x52: mnemonic = `ANL ${fmtDirect(b1)}, A`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x53: mnemonic = `ANL ${fmtDirect(b1)}, #${fmtHex2(b2)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x54: mnemonic = `ANL A, #${fmtHex2(b1)}`; ciscCategory = 'alu'; break;
      case 0x55: mnemonic = `ANL A, ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x62: mnemonic = `XRL ${fmtDirect(b1)}, A`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x63: mnemonic = `XRL ${fmtDirect(b1)}, #${fmtHex2(b2)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x64: mnemonic = `XRL A, #${fmtHex2(b1)}`; ciscCategory = 'alu'; break;
      case 0x65: mnemonic = `XRL A, ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      case 0x74: mnemonic = `MOV A, #${fmtHex2(b1)}`; ciscCategory = 'mov'; break;
      case 0x75: mnemonic = `MOV ${fmtDirect(b1)}, #${fmtHex2(b2)}`; ciscCategory = 'mov'; markDirect(b1); break;
      case 0x83: mnemonic = 'MOVC A, @A+PC'; ciscCategory = 'mov'; break;
      case 0x93: mnemonic = 'MOVC A, @A+DPTR'; ciscCategory = 'mov'; usesDptr = true; break;
      case 0x84: mnemonic = 'DIV AB'; ciscCategory = 'muldiv'; break;
      case 0xa4: mnemonic = 'MUL AB'; ciscCategory = 'muldiv'; break;
      case 0x85: mnemonic = `MOV ${fmtDirect(b2)}, ${fmtDirect(b1)}`; ciscCategory = 'mov'; markDirect(b1); markDirect(b2); break;
      case 0x90: mnemonic = `MOV DPTR, #0x${((b1 << 8) | b2).toString(16).padStart(4, '0').toUpperCase()}`; ciscCategory = 'mov'; usesDptr = true; break;
      case 0xa3: mnemonic = 'INC DPTR'; ciscCategory = 'alu'; usesDptr = true; break;
      case 0xb2: mnemonic = `CPL ${fmtBit(b1)}`; ciscCategory = 'bit'; usesBitUnit = true; usesSfr = b1 >= 0x80; break;
      case 0xc2: mnemonic = `CLR ${fmtBit(b1)}`; ciscCategory = 'bit'; usesBitUnit = true; usesSfr = b1 >= 0x80; break;
      case 0xd2: mnemonic = `SETB ${fmtBit(b1)}`; ciscCategory = 'bit'; usesBitUnit = true; usesSfr = b1 >= 0x80; break;
      case 0xc3: mnemonic = 'CLR C'; ciscCategory = 'bit'; usesBitUnit = true; break;
      case 0xd3: mnemonic = 'SETB C'; ciscCategory = 'bit'; usesBitUnit = true; break;
      case 0xb3: mnemonic = 'CPL C'; ciscCategory = 'bit'; usesBitUnit = true; break;
      case 0xb4: mnemonic = `CJNE A, #${fmtHex2(b1)}, ${tgtStr(tgt2)}`; ciscCategory = 'branch'; break;
      case 0xb5: mnemonic = `CJNE A, ${fmtDirect(b1)}, ${tgtStr(tgt2)}`; ciscCategory = 'branch'; markDirect(b1); break;
      case 0xc0: mnemonic = `PUSH ${fmtDirect(b1)}`; ciscCategory = 'stack'; usesRam = true; markDirect(b1); break;
      case 0xd0: mnemonic = `POP ${fmtDirect(b1)}`; ciscCategory = 'stack'; usesRam = true; markDirect(b1); break;
      case 0xc4: mnemonic = 'SWAP A'; ciscCategory = 'alu'; break;
      case 0xd4: mnemonic = 'DA A'; ciscCategory = 'alu'; break;
      case 0xd5: mnemonic = `DJNZ ${fmtDirect(b1)}, ${tgtStr(tgt2)}`; ciscCategory = 'branch'; markDirect(b1); break;
      case 0xe4: mnemonic = 'CLR A'; ciscCategory = 'alu'; break;
      case 0xf4: mnemonic = 'CPL A'; ciscCategory = 'alu'; break;
      case 0xe5: mnemonic = `MOV A, ${fmtDirect(b1)}`; ciscCategory = 'mov'; markDirect(b1); break;
      case 0xf5: mnemonic = `MOV ${fmtDirect(b1)}, A`; ciscCategory = 'mov'; markDirect(b1); break;
      case 0x94: mnemonic = `SUBB A, #${fmtHex2(b1)}`; ciscCategory = 'alu'; break;
      case 0x95: mnemonic = `SUBB A, ${fmtDirect(b1)}`; ciscCategory = 'alu'; markDirect(b1); break;
      default:
        if (op === 0x92 || op === 0xa2 || op === 0x72 || op === 0x82 || op === 0xa0 || op === 0xb0) {
          ciscCategory = 'bit';
          usesBitUnit = true;
        }
        break;
    }
  }

  return {
    seq,
    pc,
    line,
    hex,
    mnemonic,
    bytes: len,
    baseCycles: cyc,
    ciscCategory,
    usesDptr,
    usesRam,
    usesSfr,
    usesBitUnit,
  };
}
