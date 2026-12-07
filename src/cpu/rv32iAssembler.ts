import type { AssembleResult, AssemblerError, ListingLine } from './types';

const ABI_REG_MAP: Record<string, number> = {
  zero: 0,
  ra: 1,
  sp: 2,
  gp: 3,
  tp: 4,
  t0: 5,
  t1: 6,
  t2: 7,
  s0: 8,
  fp: 8,
  s1: 9,
  a0: 10,
  a1: 11,
  a2: 12,
  a3: 13,
  a4: 14,
  a5: 15,
  a6: 16,
  a7: 17,
  s2: 18,
  s3: 19,
  s4: 20,
  s5: 21,
  s6: 22,
  s7: 23,
  s8: 24,
  s9: 25,
  s10: 26,
  s11: 27,
  t3: 28,
  t4: 29,
  t5: 30,
  t6: 31,
};

for (let i = 0; i < 32; i++) {
  ABI_REG_MAP[`x${i}`] = i;
}

export const RV32I_ABI_NAMES = [
  'zero', 'ra', 'sp', 'gp', 'tp', 't0', 't1', 't2',
  's0', 's1', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5',
  'a6', 'a7', 's2', 's3', 's4', 's5', 's6', 's7',
  's8', 's9', 's10', 's11', 't3', 't4', 't5', 't6',
];

function stripComment(line: string): string {
  let inString = false;
  let quoteChar = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inString) {
      if (ch === '\\' && i + 1 < line.length) {
        i++;
        continue;
      }
      if (ch === quoteChar) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quoteChar = ch;
      continue;
    }
    if (ch === '#' || ch === ';') {
      return line.slice(0, i);
    }
    if (ch === '/' && line[i + 1] === '/') {
      return line.slice(0, i);
    }
  }
  return line;
}

function splitOperands(rest: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inStr = false;
  let q = '';
  let depth = 0;
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (inStr) {
      cur += ch;
      if (ch === '\\' && i + 1 < rest.length) {
        cur += rest[++i];
        continue;
      }
      if (ch === q) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      q = ch;
      cur += ch;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    if (ch === ',' && depth === 0) {
      const trimmed = cur.trim();
      if (trimmed) out.push(trimmed);
      cur = '';
      continue;
    }
    cur += ch;
  }
  const tail = cur.trim();
  if (tail) out.push(tail);
  return out;
}

function parseReg(token: string): number | null {
  const key = token.trim().toLowerCase();
  return key in ABI_REG_MAP ? ABI_REG_MAP[key] : null;
}

function evalExpr(raw: string, symbols: Record<string, number>): number | null {
  const s = raw.trim();
  if (!s) return null;

  // Handle %hi(expr) and %lo(expr)
  const hiMatch = s.match(/^%hi\((.+)\)$/i);
  if (hiMatch) {
    const v = evalExpr(hiMatch[1], symbols);
    if (v === null) return null;
    return ((v + 0x800) >> 12) & 0xfffff;
  }
  const loMatch = s.match(/^%lo\((.+)\)$/i);
  if (loMatch) {
    const v = evalExpr(loMatch[1], symbols);
    if (v === null) return null;
    let lo = v & 0xfff;
    if (lo & 0x800) lo -= 0x1000;
    return lo;
  }

  // Character literal
  if (s.length === 3 && s.startsWith("'") && s.endsWith("'")) {
    return s.charCodeAt(1);
  }

  // Handle simple + or - binary expressions (e.g. GPIO_BASE + 4)
  let depth = 0;
  for (let i = s.length - 1; i > 0; i--) {
    const ch = s[i];
    if (ch === ')') depth++;
    else if (ch === '(') depth--;
    else if (depth === 0 && (ch === '+' || ch === '-' || ch === '|')) {
      const lhs = evalExpr(s.slice(0, i), symbols);
      const rhs = evalExpr(s.slice(i + 1), symbols);
      if (lhs === null || rhs === null) return null;
      if (ch === '+') return (lhs + rhs) | 0;
      if (ch === '-') return (lhs - rhs) | 0;
      return (lhs | rhs) | 0;
    }
  }

  if (s.startsWith('-')) {
    const v = evalExpr(s.slice(1), symbols);
    return v === null ? null : -v;
  }
  if (s.startsWith('+')) {
    return evalExpr(s.slice(1), symbols);
  }
  if (/^0x[0-9a-f]+$/i.test(s)) {
    return parseInt(s, 16) | 0;
  }
  if (/^0b[01]+$/i.test(s)) {
    return parseInt(s.slice(2), 2) | 0;
  }
  if (/^\d+$/.test(s)) {
    return parseInt(s, 10) | 0;
  }
  if (s in symbols) {
    return symbols[s];
  }
  return null;
}

function parseMemOperand(
  token: string,
  symbols: Record<string, number>
): { offset: number; rs1: number } | null {
  const m = token.trim().match(/^(.+?)\(([^)]+)\)$/);
  if (m) {
    const offStr = m[1].trim();
    const rs1 = parseReg(m[2]);
    if (rs1 === null) return null;
    const offset = offStr ? evalExpr(offStr, symbols) : 0;
    if (offset === null) return null;
    return { offset, rs1 };
  }
  const parenOnly = token.trim().match(/^\(([^)]+)\)$/);
  if (parenOnly) {
    const rs1 = parseReg(parenOnly[1]);
    return rs1 === null ? null : { offset: 0, rs1 };
  }
  return null;
}

function parseStringLiteral(raw: string): number[] | null {
  const s = raw.trim();
  if (!s.startsWith('"') || !s.endsWith('"') || s.length < 2) return null;
  const out: number[] = [];
  for (let i = 1; i < s.length - 1; i++) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length - 1) {
      const next = s[++i];
      if (next === 'n') out.push(10);
      else if (next === 'r') out.push(13);
      else if (next === 't') out.push(9);
      else if (next === '0') out.push(0);
      else out.push(next.charCodeAt(0));
    } else {
      out.push(ch.charCodeAt(0));
    }
  }
  return out;
}

function encR(funct7: number, rs2: number, rs1: number, funct3: number, rd: number, opcode = 0x33): number {
  return (
    (((funct7 & 0x7f) << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      ((rd & 0x1f) << 7) |
      (opcode & 0x7f)) >>>
    0
  );
}

function encI(imm: number, rs1: number, funct3: number, rd: number, opcode: number): number {
  return (
    ((((imm & 0xfff) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      ((rd & 0x1f) << 7) |
      (opcode & 0x7f)) >>>
      0)
  );
}

function encS(imm: number, rs2: number, rs1: number, funct3: number, opcode = 0x23): number {
  const imm11_5 = (imm >> 5) & 0x7f;
  const imm4_0 = imm & 0x1f;
  return (
    ((imm11_5 << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      (imm4_0 << 7) |
      (opcode & 0x7f)) >>>
    0
  );
}

function encB(imm: number, rs2: number, rs1: number, funct3: number): number {
  const b12 = (imm >> 12) & 1;
  const b11 = (imm >> 11) & 1;
  const b10_5 = (imm >> 5) & 0x3f;
  const b4_1 = (imm >> 1) & 0xf;
  return (
    ((b12 << 31) |
      (b10_5 << 25) |
      ((rs2 & 0x1f) << 20) |
      ((rs1 & 0x1f) << 15) |
      ((funct3 & 0x7) << 12) |
      (b4_1 << 8) |
      (b11 << 7) |
      0x63) >>>
    0
  );
}

function encU(imm20: number, rd: number, opcode: number): number {
  return (((imm20 & 0xfffff) << 12) | ((rd & 0x1f) << 7) | (opcode & 0x7f)) >>> 0;
}

function encJ(imm: number, rd: number): number {
  const b20 = (imm >> 20) & 1;
  const b10_1 = (imm >> 1) & 0x3ff;
  const b11 = (imm >> 11) & 1;
  const b19_12 = (imm >> 12) & 0xff;
  return (
    ((b20 << 31) |
      (b10_1 << 21) |
      (b11 << 20) |
      (b19_12 << 12) |
      ((rd & 0x1f) << 7) |
      0x6f) >>>
    0
  );
}

interface ParsedStmt {
  lineNum: number;
  rawLine: string;
  address: number;
  op: string;
  operands: string[];
  byteSize: number;
}

export function assembleRv32i(source: string): AssembleResult {
  const errors: AssemblerError[] = [];
  const symbols: Record<string, number> = {
    GPIO_DIR: 0x40000000,
    GPIO_OUT: 0x40000004,
    GPIO_IN: 0x40000008,
    GPIO_PU: 0x4000000c,
    PWM_EN: 0x40000010,
    PWM0_DUTY: 0x40000014,
    PWM1_DUTY: 0x40000018,
    PWM_DIV: 0x4000001c,
    ADC_CTRL: 0x40000020,
    ADC_DATA: 0x40000024,
    ADC_CH0: 0x40000028,
    ADC_CH1: 0x4000002c,
    UART_TX: 0x40000030,
    UART_RX: 0x40000034,
    UART_STAT: 0x40000038,
    TMR_CTRL: 0x40000040,
    TMR_CNT: 0x40000044,
    TMR_CMP: 0x40000048,
    IRQ_EN: 0x40000050,
    IRQ_PEND: 0x40000054,
    IRQ_VEC: 0x40000058,
  };

  const stmts: ParsedStmt[] = [];
  const lines = source.split(/\r?\n/);
  let pc = 0;

  // Pass 1: collect labels, directives, and calculate statement byte sizes
  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];
    let text = stripComment(rawLine).trim();
    if (!text) continue;

    // Extract any leading labels (support multiple labels on a line)
    while (true) {
      const lblMatch = text.match(/^([A-Za-z_.$][A-Za-z0-9_.$]*)\s*:\s*(.*)$/);
      if (!lblMatch) break;
      const labelName = lblMatch[1];
      if (labelName in symbols && symbols[labelName] !== pc) {
        errors.push({ line: lineNum, message: `Duplicate label "${labelName}"` });
      } else {
        symbols[labelName] = pc;
      }
      text = lblMatch[2].trim();
      if (!text) break;
    }
    if (!text) continue;

    const firstSpace = text.search(/\s/);
    const op = (firstSpace === -1 ? text : text.slice(0, firstSpace)).toLowerCase();
    const rest = firstSpace === -1 ? '' : text.slice(firstSpace + 1).trim();
    const operands = rest ? splitOperands(rest) : [];

    if (op === '.equ' || op === 'equ' || op === '.set') {
      if (operands.length < 2) {
        errors.push({ line: lineNum, message: `${op} requires name and value` });
        continue;
      }
      const val = evalExpr(operands[1], symbols);
      if (val === null) {
        errors.push({ line: lineNum, message: `Cannot evaluate constant "${operands[1]}"` });
        continue;
      }
      symbols[operands[0].trim()] = val;
      continue;
    }

    if (op === '.text' || op === '.globl' || op === '.global' || op === '.align') {
      if (op === '.align') {
        const pow = operands[0] ? evalExpr(operands[0], symbols) ?? 2 : 2;
        const align = 1 << Math.max(0, Math.min(8, pow));
        pc = (pc + align - 1) & ~(align - 1);
      }
      continue;
    }

    if (op === '.org') {
      const target = operands[0] ? evalExpr(operands[0], symbols) : null;
      if (target === null || target < 0 || target >= 4096) {
        errors.push({ line: lineNum, message: `Invalid .org address "${operands[0] ?? ''}"` });
        continue;
      }
      pc = target;
      continue;
    }

    let byteSize = 4;
    if (op === '.word') {
      byteSize = Math.max(1, operands.length) * 4;
    } else if (op === '.half') {
      byteSize = Math.max(1, operands.length) * 2;
    } else if (op === '.byte') {
      byteSize = Math.max(1, operands.length);
    } else if (op === '.asciz' || op === '.ascii' || op === '.string') {
      const bytes = operands[0] ? parseStringLiteral(operands[0]) : null;
      if (!bytes) {
        errors.push({ line: lineNum, message: `Expected quoted string for ${op}` });
        continue;
      }
      byteSize = bytes.length + (op === '.ascii' ? 0 : 1);
    } else if (op === 'li') {
      if (operands.length >= 2) {
        const imm = evalExpr(operands[1], symbols);
        if (imm !== null && imm >= -2048 && imm <= 2047) {
          byteSize = 4;
        } else {
          byteSize = 8;
        }
      }
    } else if (op === 'la') {
      byteSize = 8;
    }

    stmts.push({ lineNum, rawLine, address: pc, op, operands, byteSize });
    pc += byteSize;
  }

  const romSize = Math.min(4096, Math.max(pc, 4));
  const rom = new Uint8Array(4096);
  const listing: ListingLine[] = [];
  const lineToAddr: Record<number, number> = {};
  const addrToLine: Record<number, number> = {};

  const emitWord = (addr: number, word: number, lineNum: number) => {
    if (addr + 4 > rom.length) {
      errors.push({ line: lineNum, message: `Program exceeds 4 KB ROM limit at 0x${addr.toString(16)}` });
      return;
    }
    rom[addr] = word & 0xff;
    rom[addr + 1] = (word >>> 8) & 0xff;
    rom[addr + 2] = (word >>> 16) & 0xff;
    rom[addr + 3] = (word >>> 24) & 0xff;
  };

  // Pass 2: encode machine instructions and data
  for (const st of stmts) {
    const { lineNum, address, op, operands, rawLine } = st;
    lineToAddr[lineNum] = address;
    if (!(address in addrToLine)) addrToLine[address] = lineNum;

    const fail = (msg: string) => {
      errors.push({ line: lineNum, message: msg });
    };

    const wordsOut: number[] = [];
    const rawBytesOut: number[] = [];

    const checkReg = (idx: number, label: string): number | null => {
      const tok = operands[idx];
      if (!tok) {
        fail(`Missing ${label} register`);
        return null;
      }
      const r = parseReg(tok);
      if (r === null) {
        fail(`Unknown register "${tok}"`);
        return null;
      }
      return r;
    };

    const checkImm = (idx: number, label = 'immediate'): number | null => {
      const tok = operands[idx];
      if (!tok) {
        fail(`Missing ${label}`);
        return null;
      }
      const v = evalExpr(tok, symbols);
      if (v === null) {
        fail(`Undefined symbol or invalid ${label} "${tok}"`);
        return null;
      }
      return v;
    };

    const rTypeMap: Record<string, [number, number]> = {
      add: [0x00, 0],
      sub: [0x20, 0],
      sll: [0x00, 1],
      slt: [0x00, 2],
      sltu: [0x00, 3],
      xor: [0x00, 4],
      srl: [0x00, 5],
      sra: [0x20, 5],
      or: [0x00, 6],
      and: [0x00, 7],
    };

    const iAluMap: Record<string, number> = {
      addi: 0,
      slti: 2,
      sltiu: 3,
      xori: 4,
      ori: 6,
      andi: 7,
    };

    const shiftImmMap: Record<string, [number, number]> = {
      slli: [0x00, 1],
      srli: [0x00, 5],
      srai: [0x20, 5],
    };

    const loadMap: Record<string, number> = {
      lb: 0,
      lh: 1,
      lw: 2,
      lbu: 4,
      lhu: 5,
    };

    const storeMap: Record<string, number> = {
      sb: 0,
      sh: 1,
      sw: 2,
    };

    const branchMap: Record<string, number> = {
      beq: 0,
      bne: 1,
      blt: 4,
      bge: 5,
      bltu: 6,
      bgeu: 7,
    };

    if (op in rTypeMap) {
      const rd = checkReg(0, 'destination');
      const rs1 = checkReg(1, 'source 1');
      const rs2 = checkReg(2, 'source 2');
      if (rd !== null && rs1 !== null && rs2 !== null) {
        const [f7, f3] = rTypeMap[op];
        wordsOut.push(encR(f7, rs2, rs1, f3, rd));
      }
    } else if (op in iAluMap) {
      const rd = checkReg(0, 'destination');
      const rs1 = checkReg(1, 'source 1');
      const imm = checkImm(2);
      if (rd !== null && rs1 !== null && imm !== null) {
        if (imm < -2048 || imm > 2047) {
          fail(`Immediate ${imm} out of 12-bit signed range (-2048..2047)`);
        } else {
          wordsOut.push(encI(imm, rs1, iAluMap[op], rd, 0x13));
        }
      }
    } else if (op in shiftImmMap) {
      const rd = checkReg(0, 'destination');
      const rs1 = checkReg(1, 'source 1');
      const shamt = checkImm(2, 'shift amount');
      if (rd !== null && rs1 !== null && shamt !== null) {
        if (shamt < 0 || shamt > 31) {
          fail(`Shift amount ${shamt} must be 0..31`);
        } else {
          const [f7, f3] = shiftImmMap[op];
          wordsOut.push(encI(((f7 & 0x7f) << 5) | (shamt & 0x1f), rs1, f3, rd, 0x13));
        }
      }
    } else if (op in loadMap) {
      const rd = checkReg(0, 'destination');
      let mem = operands[1] ? parseMemOperand(operands[1], symbols) : null;
      if (!mem && operands.length === 3) {
        const rs1 = checkReg(1, 'base');
        const off = checkImm(2, 'offset');
        if (rs1 !== null && off !== null) mem = { rs1, offset: off };
      }
      if (!mem) {
        if (rd !== null) fail(`Invalid memory operand "${operands[1] ?? ''}" (expected offset(base))`);
      } else if (rd !== null) {
        wordsOut.push(encI(mem.offset, mem.rs1, loadMap[op], rd, 0x03));
      }
    } else if (op in storeMap) {
      const rs2 = checkReg(0, 'source');
      let mem = operands[1] ? parseMemOperand(operands[1], symbols) : null;
      if (!mem && operands.length === 3) {
        const rs1 = checkReg(1, 'base');
        const off = checkImm(2, 'offset');
        if (rs1 !== null && off !== null) mem = { rs1, offset: off };
      }
      if (!mem) {
        if (rs2 !== null) fail(`Invalid memory operand "${operands[1] ?? ''}" (expected offset(base))`);
      } else if (rs2 !== null) {
        wordsOut.push(encS(mem.offset, rs2, mem.rs1, storeMap[op]));
      }
    } else if (op in branchMap) {
      const rs1 = checkReg(0, 'rs1');
      const rs2 = checkReg(1, 'rs2');
      const target = checkImm(2, 'branch target');
      if (rs1 !== null && rs2 !== null && target !== null) {
        const off = target - address;
        if (off < -4096 || off > 4094 || off % 2 !== 0) {
          fail(`Branch offset ${off} out of range`);
        } else {
          wordsOut.push(encB(off, rs2, rs1, branchMap[op]));
        }
      }
    } else if (op === 'bgt' || op === 'ble' || op === 'bgtu' || op === 'bleu') {
      const rs1 = checkReg(0, 'rs1');
      const rs2 = checkReg(1, 'rs2');
      const target = checkImm(2, 'branch target');
      if (rs1 !== null && rs2 !== null && target !== null) {
        const f3 = op === 'bgt' ? 4 : op === 'ble' ? 5 : op === 'bgtu' ? 6 : 7;
        wordsOut.push(encB(target - address, rs1, rs2, f3));
      }
    } else if (op === 'beqz' || op === 'bnez' || op === 'bltz' || op === 'bgez') {
      const rs1 = checkReg(0, 'rs');
      const target = checkImm(1, 'branch target');
      if (rs1 !== null && target !== null) {
        const f3 = op === 'beqz' ? 0 : op === 'bnez' ? 1 : op === 'bltz' ? 4 : 5;
        wordsOut.push(encB(target - address, 0, rs1, f3));
      }
    } else if (op === 'blez' || op === 'bgtz') {
      const rs2 = checkReg(0, 'rs');
      const target = checkImm(1, 'branch target');
      if (rs2 !== null && target !== null) {
        wordsOut.push(encB(target - address, rs2, 0, op === 'blez' ? 5 : 4));
      }
    } else if (op === 'jal') {
      if (operands.length === 1) {
        const target = checkImm(0, 'jump target');
        if (target !== null) wordsOut.push(encJ(target - address, 1));
      } else {
        const rd = checkReg(0, 'rd');
        const target = checkImm(1, 'jump target');
        if (rd !== null && target !== null) wordsOut.push(encJ(target - address, rd));
      }
    } else if (op === 'j' || op === 'call') {
      const target = checkImm(0, 'jump target');
      if (target !== null) wordsOut.push(encJ(target - address, op === 'call' ? 1 : 0));
    } else if (op === 'jalr') {
      if (operands.length === 1) {
        const rs1 = checkReg(0, 'rs1');
        if (rs1 !== null) wordsOut.push(encI(0, rs1, 0, 1, 0x67));
      } else if (operands.length === 2) {
        const rd = checkReg(0, 'rd');
        const mem = parseMemOperand(operands[1], symbols);
        if (rd !== null) {
          if (mem) {
            wordsOut.push(encI(mem.offset, mem.rs1, 0, rd, 0x67));
          } else {
            const rs1 = checkReg(1, 'rs1');
            if (rs1 !== null) wordsOut.push(encI(0, rs1, 0, rd, 0x67));
          }
        }
      } else {
        const rd = checkReg(0, 'rd');
        const rs1 = checkReg(1, 'rs1');
        const imm = checkImm(2, 'offset');
        if (rd !== null && rs1 !== null && imm !== null) {
          wordsOut.push(encI(imm, rs1, 0, rd, 0x67));
        }
      }
    } else if (op === 'jr') {
      const rs1 = checkReg(0, 'rs1');
      if (rs1 !== null) wordsOut.push(encI(0, rs1, 0, 0, 0x67));
    } else if (op === 'ret') {
      wordsOut.push(encI(0, 1, 0, 0, 0x67));
    } else if (op === 'lui' || op === 'auipc') {
      const rd = checkReg(0, 'rd');
      const imm = checkImm(1, 'upper immediate');
      if (rd !== null && imm !== null) {
        wordsOut.push(encU(imm, rd, op === 'lui' ? 0x37 : 0x17));
      }
    } else if (op === 'li' || op === 'la') {
      const rd = checkReg(0, 'rd');
      const imm = checkImm(1, 'value');
      if (rd !== null && imm !== null) {
        if (st.byteSize === 4) {
          wordsOut.push(encI(imm, 0, 0, rd, 0x13));
        } else {
          const hi20 = ((imm + 0x800) >>> 12) & 0xfffff;
          let lo12 = imm & 0xfff;
          if (lo12 & 0x800) lo12 -= 0x1000;
          wordsOut.push(encU(hi20, rd, 0x37));
          wordsOut.push(encI(lo12, rd, 0, rd, 0x13));
        }
      }
    } else if (op === 'mv') {
      const rd = checkReg(0, 'rd');
      const rs = checkReg(1, 'rs');
      if (rd !== null && rs !== null) wordsOut.push(encI(0, rs, 0, rd, 0x13));
    } else if (op === 'not') {
      const rd = checkReg(0, 'rd');
      const rs = checkReg(1, 'rs');
      if (rd !== null && rs !== null) wordsOut.push(encI(-1, rs, 4, rd, 0x13));
    } else if (op === 'neg') {
      const rd = checkReg(0, 'rd');
      const rs = checkReg(1, 'rs');
      if (rd !== null && rs !== null) wordsOut.push(encR(0x20, rs, 0, 0, rd));
    } else if (op === 'nop') {
      wordsOut.push(0x00000013);
    } else if (op === 'ecall') {
      wordsOut.push(0x00000073);
    } else if (op === 'ebreak') {
      wordsOut.push(0x00100073);
    } else if (op === 'wfi') {
      wordsOut.push(0x10500073);
    } else if (op === 'mret') {
      wordsOut.push(0x30200073);
    } else if (op === '.word') {
      for (let i = 0; i < operands.length; i++) {
        const v = evalExpr(operands[i], symbols);
        if (v === null) fail(`Invalid .word value "${operands[i]}"`);
        else wordsOut.push(v >>> 0);
      }
    } else if (op === '.half') {
      for (let i = 0; i < operands.length; i++) {
        const v = evalExpr(operands[i], symbols);
        if (v === null) fail(`Invalid .half value "${operands[i]}"`);
        else {
          rawBytesOut.push(v & 0xff, (v >>> 8) & 0xff);
        }
      }
    } else if (op === '.byte') {
      for (let i = 0; i < operands.length; i++) {
        const v = evalExpr(operands[i], symbols);
        if (v === null) fail(`Invalid .byte value "${operands[i]}"`);
        else rawBytesOut.push(v & 0xff);
      }
    } else if (op === '.asciz' || op === '.ascii' || op === '.string') {
      const bytes = parseStringLiteral(operands[0] ?? '');
      if (bytes) {
        rawBytesOut.push(...bytes);
        if (op !== '.ascii') rawBytesOut.push(0);
      }
    } else {
      fail(`Unsupported RV32I instruction or directive "${op}"`);
    }

    if (wordsOut.length > 0) {
      const hexParts: string[] = [];
      for (let wi = 0; wi < wordsOut.length; wi++) {
        const w = wordsOut[wi];
        emitWord(address + wi * 4, w, lineNum);
        hexParts.push(w.toString(16).padStart(8, '0').toUpperCase());
      }
      listing.push({
        line: lineNum,
        address,
        hexBytes: hexParts.join(' '),
        source: rawLine,
      });
    } else if (rawBytesOut.length > 0) {
      for (let bi = 0; bi < rawBytesOut.length; bi++) {
        if (address + bi < rom.length) rom[address + bi] = rawBytesOut[bi];
      }
      listing.push({
        line: lineNum,
        address,
        hexBytes: rawBytesOut.slice(0, 6).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' '),
        source: rawLine,
      });
    }
  }

  return {
    ok: errors.length === 0,
    arch: 'rv32i',
    rom: rom.slice(0, Math.max(romSize, 256)),
    codeSizeBytes: pc,
    errors,
    listing,
    lineToAddr,
    addrToLine,
    symbols,
  };
}
