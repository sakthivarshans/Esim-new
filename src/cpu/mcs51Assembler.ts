import type { AssembleResult, AssemblerError, ListingLine } from './types';

export const MCS51_SFR_MAP: Record<string, number> = {
  P0: 0x80,
  SP: 0x81,
  DPL: 0x82,
  DPH: 0x83,
  PCON: 0x87,
  TCON: 0x88,
  TMOD: 0x89,
  TL0: 0x8a,
  TL1: 0x8b,
  TH0: 0x8c,
  TH1: 0x8d,
  P1: 0x90,
  P1DIR: 0x91,
  P1IN: 0x92,
  SCON: 0x98,
  SBUF: 0x99,
  P2: 0xa0,
  PWMCON: 0xa1,
  PWM0: 0xa2,
  PWM1: 0xa3,
  IE: 0xa8,
  P3: 0xb0,
  ADCCON: 0xc5,
  ADCL: 0xc6,
  ADCH: 0xc7,
  PSW: 0xd0,
  ACC: 0xe0,
  B: 0xf0,
};

export const MCS51_BIT_MAP: Record<string, number> = {
  // PSW bits (0xD0)
  P: 0xd0,
  OV: 0xd2,
  RS0: 0xd3,
  RS1: 0xd4,
  F0: 0xd5,
  AC: 0xd6,
  CY: 0xd7,
  // TCON bits (0x88)
  IT0: 0x88,
  IE0: 0x89,
  IT1: 0x8a,
  IE1: 0x8b,
  TR0: 0x8c,
  TF0: 0x8d,
  TR1: 0x8e,
  TF1: 0x8f,
  // SCON bits (0x98)
  RI: 0x98,
  TI: 0x99,
  // IE bits (0xA8)
  EX0: 0xa8,
  ET0: 0xa9,
  EX1: 0xaa,
  ET1: 0xab,
  ES: 0xac,
  EA: 0xaf,
};

// Bit-addressable P0..P3, ACC, B, PSW, TCON, SCON, IE
const BIT_BASE_SFRS: Record<string, number> = {
  P0: 0x80,
  TCON: 0x88,
  P1: 0x90,
  SCON: 0x98,
  P2: 0xa0,
  IE: 0xa8,
  P3: 0xb0,
  PSW: 0xd0,
  ACC: 0xe0,
  A: 0xe0,
  B: 0xf0,
};

function stripComment(line: string): string {
  let inStr = false;
  let q = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inStr) {
      if (ch === '\\' && i + 1 < line.length) {
        i++;
        continue;
      }
      if (ch === q) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      q = ch;
      continue;
    }
    if (ch === ';') return line.slice(0, i);
    if (ch === '/' && line[i + 1] === '/') return line.slice(0, i);
  }
  return line;
}

function splitOperands(rest: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inStr = false;
  let q = '';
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
    if (ch === ',') {
      const t = cur.trim();
      if (t) out.push(t);
      cur = '';
      continue;
    }
    cur += ch;
  }
  const tail = cur.trim();
  if (tail) out.push(tail);
  return out;
}

function evalNum(raw: string, symbols: Record<string, number>): number | null {
  const s = raw.trim();
  if (!s) return null;

  if (s.length === 3 && s.startsWith("'") && s.endsWith("'")) {
    return s.charCodeAt(1);
  }

  for (let i = s.length - 1; i > 0; i--) {
    const ch = s[i];
    if (ch === '+' || ch === '-') {
      const lhs = evalNum(s.slice(0, i), symbols);
      const rhs = evalNum(s.slice(i + 1), symbols);
      if (lhs === null || rhs === null) return null;
      return ch === '+' ? lhs + rhs : lhs - rhs;
    }
  }

  if (s.startsWith('-')) {
    const v = evalNum(s.slice(1), symbols);
    return v === null ? null : -v;
  }
  if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
  if (/^0b[01]+$/i.test(s)) return parseInt(s.slice(2), 2);
  if (/^[0-9][0-9a-f]*h$/i.test(s)) return parseInt(s.slice(0, -1), 16);
  if (/^[01]+b$/i.test(s)) return parseInt(s.slice(0, -1), 2);
  if (/^\d+$/.test(s)) return parseInt(s, 10);

  const up = s.toUpperCase();
  if (up in MCS51_SFR_MAP) return MCS51_SFR_MAP[up];
  if (s in symbols) return symbols[s];
  if (up in symbols) return symbols[up];
  return null;
}

function parseBitAddr(raw: string, symbols: Record<string, number>): number | null {
  const s = raw.trim();
  const up = s.toUpperCase();
  if (up in MCS51_BIT_MAP) return MCS51_BIT_MAP[up];

  const dotIdx = s.indexOf('.');
  if (dotIdx !== -1) {
    const baseStr = s.slice(0, dotIdx).trim();
    const bitStr = s.slice(dotIdx + 1).trim();
    const bitNum = evalNum(bitStr, symbols);
    if (bitNum === null || bitNum < 0 || bitNum > 7) return null;
    const baseUp = baseStr.toUpperCase();
    let byteAddr: number | null = null;
    if (baseUp in BIT_BASE_SFRS) byteAddr = BIT_BASE_SFRS[baseUp];
    else byteAddr = evalNum(baseStr, symbols);
    if (byteAddr === null) return null;
    if (byteAddr >= 0x20 && byteAddr <= 0x2f) {
      return ((byteAddr - 0x20) * 8 + bitNum) & 0xff;
    }
    if (byteAddr >= 0x80 && (byteAddr & 0x07) === 0) {
      return (byteAddr + bitNum) & 0xff;
    }
    return null;
  }

  const num = evalNum(s, symbols);
  if (num !== null && num >= 0 && num <= 0xff) return num;
  return null;
}

function isAcc(tok: string): boolean {
  return tok.trim().toUpperCase() === 'A';
}

function isCarry(tok: string): boolean {
  const u = tok.trim().toUpperCase();
  return u === 'C' || u === 'CY';
}

function parseRn(tok: string): number | null {
  const m = tok.trim().toUpperCase().match(/^R([0-7])$/);
  return m ? Number(m[1]) : null;
}

function parseAtRi(tok: string): number | null {
  const m = tok.trim().toUpperCase().match(/^@R([01])$/);
  return m ? Number(m[1]) : null;
}

function parseStringBytes(raw: string): number[] | null {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    if (s.length < 2) return null;
    const out: number[] = [];
    for (let i = 1; i < s.length - 1; i++) {
      const ch = s[i];
      if (ch === '\\' && i + 1 < s.length - 1) {
        const nxt = s[++i];
        if (nxt === 'n') out.push(10);
        else if (nxt === 'r') out.push(13);
        else if (nxt === 't') out.push(9);
        else if (nxt === '0') out.push(0);
        else out.push(nxt.charCodeAt(0));
      } else {
        out.push(ch.charCodeAt(0));
      }
    }
    return out;
  }
  return null;
}

interface Stmt {
  lineNum: number;
  rawLine: string;
  address: number;
  op: string;
  operands: string[];
  byteSize: number;
}

function estimateInstructionSize(op: string, operands: string[]): number | null {
  const o1 = operands[0] ?? '';
  const o2 = operands[1] ?? '';
  switch (op) {
    case 'NOP':
    case 'RET':
    case 'RETI':
    case 'DA':
      return 1;
    case 'RL':
    case 'RLC':
    case 'RR':
    case 'RRC':
    case 'SWAP':
      return 1;
    case 'MUL':
    case 'DIV':
      return 1;
    case 'CLR':
    case 'CPL':
    case 'SETB':
      return isAcc(o1) || isCarry(o1) ? 1 : 2;
    case 'INC':
      if (o1.trim().toUpperCase() === 'DPTR') return 1;
      if (isAcc(o1) || parseRn(o1) !== null || parseAtRi(o1) !== null) return 1;
      return 2;
    case 'DEC':
      if (isAcc(o1) || parseRn(o1) !== null || parseAtRi(o1) !== null) return 1;
      return 2;
    case 'PUSH':
    case 'POP':
      return 2;
    case 'AJMP':
    case 'ACALL':
    case 'SJMP':
    case 'JZ':
    case 'JNZ':
    case 'JC':
    case 'JNC':
      return 2;
    case 'LJMP':
    case 'LCALL':
      return 3;
    case 'JB':
    case 'JNB':
    case 'JBC':
    case 'CJNE':
      return 3;
    case 'DJNZ':
      return parseRn(o1) !== null ? 2 : 3;
    case 'MOVC':
      return 1;
    case 'XCH':
      if (parseRn(o2) !== null || parseAtRi(o2) !== null) return 1;
      return 2;
    case 'ADD':
    case 'ADDC':
    case 'SUBB':
      if (parseRn(o2) !== null || parseAtRi(o2) !== null) return 1;
      return 2;
    case 'ANL':
    case 'ORL':
    case 'XRL':
      if (isCarry(o1)) return 2;
      if (isAcc(o1)) {
        if (parseRn(o2) !== null || parseAtRi(o2) !== null) return 1;
        return 2;
      }
      return o2.trim().startsWith('#') ? 3 : 2;
    case 'MOV': {
      if (o1.trim().toUpperCase() === 'DPTR') return 3;
      if (isCarry(o1) || isCarry(o2)) return 2;
      if (isAcc(o1)) {
        if (parseRn(o2) !== null || parseAtRi(o2) !== null) return 1;
        return 2;
      }
      if (parseRn(o1) !== null || parseAtRi(o1) !== null) {
        return isAcc(o2) ? 1 : 2;
      }
      // direct dst
      if (isAcc(o2) || parseRn(o2) !== null || parseAtRi(o2) !== null) return 2;
      return 3; // direct, direct OR direct, #imm
    }
    default:
      return null;
  }
}

export function assembleMcs51(source: string): AssembleResult {
  const errors: AssemblerError[] = [];
  const symbols: Record<string, number> = { ...MCS51_SFR_MAP, ...MCS51_BIT_MAP };
  const stmts: Stmt[] = [];
  const lines = source.split(/\r?\n/);
  let pc = 0;

  // Pass 1
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    let text = stripComment(rawLine).trim();
    if (!text) continue;

    while (true) {
      const m = text.match(/^([A-Za-z_.$][A-Za-z0-9_.$]*)\s*:\s*(.*)$/);
      if (!m) break;
      const lbl = m[1].toUpperCase();
      if (lbl in symbols && symbols[lbl] !== pc) {
        errors.push({ line: lineNum, message: `Duplicate label "${m[1]}"` });
      } else {
        symbols[lbl] = pc;
        symbols[m[1]] = pc;
      }
      text = m[2].trim();
      if (!text) break;
    }
    if (!text) continue;

    // Handle `NAME EQU VAL`
    const equInline = text.match(/^([A-Za-z_.$][A-Za-z0-9_.$]*)\s+EQU\s+(.+)$/i);
    if (equInline) {
      const v = evalNum(equInline[2], symbols);
      if (v === null) {
        errors.push({ line: lineNum, message: `Invalid EQU expression "${equInline[2]}"` });
      } else {
        symbols[equInline[1]] = v;
        symbols[equInline[1].toUpperCase()] = v;
      }
      continue;
    }

    const sp = text.search(/\s/);
    const op = (sp === -1 ? text : text.slice(0, sp)).toUpperCase().replace(/^\./, '');
    const rest = sp === -1 ? '' : text.slice(sp + 1).trim();
    const operands = rest ? splitOperands(rest) : [];

    if (op === 'END') break;
    if (op === 'ORG') {
      const addr = operands[0] ? evalNum(operands[0], symbols) : null;
      if (addr === null || addr < 0 || addr >= 4096) {
        errors.push({ line: lineNum, message: `Invalid ORG address "${operands[0] ?? ''}"` });
      } else {
        pc = addr;
      }
      continue;
    }
    if (op === 'EQU') {
      if (operands.length < 2) {
        errors.push({ line: lineNum, message: 'EQU requires symbol and value' });
      } else {
        const v = evalNum(operands[1], symbols);
        if (v === null) errors.push({ line: lineNum, message: `Invalid EQU value "${operands[1]}"` });
        else {
          symbols[operands[0].trim()] = v;
          symbols[operands[0].trim().toUpperCase()] = v;
        }
      }
      continue;
    }

    let size: number | null = null;
    if (op === 'DB' || op === 'BYTE') {
      let count = 0;
      for (const item of operands) {
        const str = parseStringBytes(item);
        count += str ? str.length : 1;
      }
      size = Math.max(1, count);
    } else if (op === 'DW' || op === 'WORD') {
      size = Math.max(1, operands.length) * 2;
    } else {
      size = estimateInstructionSize(op, operands);
    }

    if (size === null) {
      errors.push({ line: lineNum, message: `Unknown 8051 mnemonic "${op}"` });
      continue;
    }

    stmts.push({ lineNum, rawLine, address: pc, op, operands, byteSize: size });
    pc += size;
  }

  const rom = new Uint8Array(4096);
  const listing: ListingLine[] = [];
  const lineToAddr: Record<number, number> = {};
  const addrToLine: Record<number, number> = {};
  let codeSizeBytes = 0;

  // Pass 2
  for (const st of stmts) {
    const { lineNum, address, op, operands, rawLine } = st;
    lineToAddr[lineNum] = address;
    if (!(address in addrToLine)) addrToLine[address] = lineNum;

    const fail = (msg: string) => errors.push({ line: lineNum, message: msg });
    const bytes: number[] = [];
    const o1 = operands[0] ?? '';
    const o2 = operands[1] ?? '';
    const o3 = operands[2] ?? '';

    const needNum = (tok: string, what: string): number | null => {
      if (!tok) {
        fail(`Missing ${what}`);
        return null;
      }
      const v = evalNum(tok, symbols);
      if (v === null) {
        fail(`Undefined symbol or invalid ${what} "${tok}"`);
        return null;
      }
      return v;
    };

    const needImm = (tok: string): number | null => {
      if (!tok.trim().startsWith('#')) {
        fail(`Expected immediate #value, got "${tok}"`);
        return null;
      }
      return needNum(tok.trim().slice(1), 'immediate');
    };

    const needRel = (tok: string, instLen: number): number | null => {
      const target = needNum(tok, 'jump target');
      if (target === null) return null;
      const rel = target - (address + instLen);
      if (rel < -128 || rel > 127) {
        fail(`Relative jump offset ${rel} out of -128..127 range`);
        return null;
      }
      return rel & 0xff;
    };

    const needBit = (tok: string): number | null => {
      const b = parseBitAddr(tok, symbols);
      if (b === null) {
        fail(`Invalid bit address "${tok}"`);
        return null;
      }
      return b;
    };

    const needDirect = (tok: string): number | null => {
      const d = needNum(tok, 'direct address');
      if (d === null) return null;
      if (d < 0 || d > 0xff) {
        fail(`Direct address 0x${d.toString(16)} out of 0x00..0xFF`);
        return null;
      }
      return d;
    };

    if (op === 'NOP') bytes.push(0x00);
    else if (op === 'RET') bytes.push(0x22);
    else if (op === 'RETI') bytes.push(0x32);
    else if (op === 'DA') bytes.push(0xd4);
    else if (op === 'RL') bytes.push(0x23);
    else if (op === 'RLC') bytes.push(0x33);
    else if (op === 'RR') bytes.push(0x03);
    else if (op === 'RRC') bytes.push(0x13);
    else if (op === 'SWAP') bytes.push(0xc4);
    else if (op === 'MUL') bytes.push(0xa4);
    else if (op === 'DIV') bytes.push(0x84);
    else if (op === 'MOVC') {
      const up2 = o2.toUpperCase().replace(/\s+/g, '');
      if (!isAcc(o1)) fail('MOVC destination must be A');
      else if (up2 === '@A+DPTR') bytes.push(0x93);
      else if (up2 === '@A+PC') bytes.push(0x83);
      else fail(`Unsupported MOVC operand "${o2}"`);
    } else if (op === 'CLR' || op === 'CPL' || op === 'SETB') {
      if (isAcc(o1)) {
        if (op === 'CLR') bytes.push(0xe4);
        else if (op === 'CPL') bytes.push(0xf4);
        else fail('SETB cannot operate on A');
      } else if (isCarry(o1)) {
        bytes.push(op === 'CLR' ? 0xc3 : op === 'CPL' ? 0xb3 : 0xd3);
      } else {
        const b = needBit(o1);
        if (b !== null) bytes.push(op === 'CLR' ? 0xc2 : op === 'CPL' ? 0xb2 : 0xd2, b);
      }
    } else if (op === 'INC') {
      const rn = parseRn(o1);
      const ri = parseAtRi(o1);
      if (o1.toUpperCase() === 'DPTR') bytes.push(0xa3);
      else if (isAcc(o1)) bytes.push(0x04);
      else if (rn !== null) bytes.push(0x08 + rn);
      else if (ri !== null) bytes.push(0x06 + ri);
      else {
        const d = needDirect(o1);
        if (d !== null) bytes.push(0x05, d);
      }
    } else if (op === 'DEC') {
      const rn = parseRn(o1);
      const ri = parseAtRi(o1);
      if (isAcc(o1)) bytes.push(0x14);
      else if (rn !== null) bytes.push(0x18 + rn);
      else if (ri !== null) bytes.push(0x16 + ri);
      else {
        const d = needDirect(o1);
        if (d !== null) bytes.push(0x15, d);
      }
    } else if (op === 'PUSH' || op === 'POP') {
      const d = needDirect(o1);
      if (d !== null) bytes.push(op === 'PUSH' ? 0xc0 : 0xd0, d);
    } else if (op === 'AJMP' || op === 'ACALL') {
      const t = needNum(o1, 'address');
      if (t !== null) {
        const page = (t >> 8) & 0x07;
        bytes.push((page << 5) | (op === 'AJMP' ? 0x01 : 0x11), t & 0xff);
      }
    } else if (op === 'LJMP' || op === 'LCALL') {
      const t = needNum(o1, 'address');
      if (t !== null) bytes.push(op === 'LJMP' ? 0x02 : 0x12, (t >> 8) & 0xff, t & 0xff);
    } else if (op === 'SJMP' || op === 'JZ' || op === 'JNZ' || op === 'JC' || op === 'JNC') {
      const rel = needRel(o1, 2);
      const opc = op === 'SJMP' ? 0x80 : op === 'JZ' ? 0x60 : op === 'JNZ' ? 0x70 : op === 'JC' ? 0x40 : 0x50;
      if (rel !== null) bytes.push(opc, rel);
    } else if (op === 'JB' || op === 'JNB' || op === 'JBC') {
      const b = needBit(o1);
      const rel = needRel(o2, 3);
      const opc = op === 'JB' ? 0x20 : op === 'JNB' ? 0x30 : 0x10;
      if (b !== null && rel !== null) bytes.push(opc, b, rel);
    } else if (op === 'DJNZ') {
      const rn = parseRn(o1);
      if (rn !== null) {
        const rel = needRel(o2, 2);
        if (rel !== null) bytes.push(0xd8 + rn, rel);
      } else {
        const d = needDirect(o1);
        const rel = needRel(o2, 3);
        if (d !== null && rel !== null) bytes.push(0xd5, d, rel);
      }
    } else if (op === 'CJNE') {
      const rn = parseRn(o1);
      const ri = parseAtRi(o1);
      const rel = needRel(o3, 3);
      if (rel !== null) {
        if (isAcc(o1)) {
          if (o2.trim().startsWith('#')) {
            const imm = needImm(o2);
            if (imm !== null) bytes.push(0xb4, imm & 0xff, rel);
          } else {
            const d = needDirect(o2);
            if (d !== null) bytes.push(0xb5, d, rel);
          }
        } else if (rn !== null) {
          const imm = needImm(o2);
          if (imm !== null) bytes.push(0xb8 + rn, imm & 0xff, rel);
        } else if (ri !== null) {
          const imm = needImm(o2);
          if (imm !== null) bytes.push(0xb6 + ri, imm & 0xff, rel);
        } else {
          fail(`Invalid CJNE first operand "${o1}"`);
        }
      }
    } else if (op === 'XCH') {
      if (!isAcc(o1)) fail('XCH first operand must be A');
      else {
        const rn = parseRn(o2);
        const ri = parseAtRi(o2);
        if (rn !== null) bytes.push(0xc8 + rn);
        else if (ri !== null) bytes.push(0xc6 + ri);
        else {
          const d = needDirect(o2);
          if (d !== null) bytes.push(0xc5, d);
        }
      }
    } else if (op === 'ADD' || op === 'ADDC' || op === 'SUBB') {
      if (!isAcc(o1)) fail(`${op} first operand must be A`);
      else {
        const base = op === 'ADD' ? 0x20 : op === 'ADDC' ? 0x30 : 0x90;
        const rn = parseRn(o2);
        const ri = parseAtRi(o2);
        if (rn !== null) bytes.push(base + 0x08 + rn);
        else if (ri !== null) bytes.push(base + 0x06 + ri);
        else if (o2.trim().startsWith('#')) {
          const imm = needImm(o2);
          if (imm !== null) bytes.push(base + 0x04, imm & 0xff);
        } else {
          const d = needDirect(o2);
          if (d !== null) bytes.push(base + 0x05, d);
        }
      }
    } else if (op === 'ANL' || op === 'ORL' || op === 'XRL') {
      const base = op === 'ANL' ? 0x50 : op === 'ORL' ? 0x40 : 0x60;
      if (isCarry(o1)) {
        if (op === 'XRL') fail('XRL C, bit is not supported on 8051');
        else {
          const inv = o2.trim().startsWith('/');
          const b = needBit(inv ? o2.trim().slice(1) : o2);
          if (b !== null) {
            const opc = op === 'ANL' ? (inv ? 0xb0 : 0x82) : (inv ? 0xa0 : 0x72);
            bytes.push(opc, b);
          }
        }
      } else if (isAcc(o1)) {
        const rn = parseRn(o2);
        const ri = parseAtRi(o2);
        if (rn !== null) bytes.push(base + 0x08 + rn);
        else if (ri !== null) bytes.push(base + 0x06 + ri);
        else if (o2.trim().startsWith('#')) {
          const imm = needImm(o2);
          if (imm !== null) bytes.push(base + 0x04, imm & 0xff);
        } else {
          const d = needDirect(o2);
          if (d !== null) bytes.push(base + 0x05, d);
        }
      } else {
        const d = needDirect(o1);
        if (d !== null) {
          if (isAcc(o2)) bytes.push(base + 0x02, d);
          else if (o2.trim().startsWith('#')) {
            const imm = needImm(o2);
            if (imm !== null) bytes.push(base + 0x03, d, imm & 0xff);
          } else fail(`Invalid second operand "${o2}" for ${op} direct`);
        }
      }
    } else if (op === 'MOV') {
      if (o1.toUpperCase() === 'DPTR') {
        const imm = needImm(o2);
        if (imm !== null) bytes.push(0x90, (imm >> 8) & 0xff, imm & 0xff);
      } else if (isCarry(o1)) {
        const b = needBit(o2);
        if (b !== null) bytes.push(0xa2, b);
      } else if (isCarry(o2)) {
        const b = needBit(o1);
        if (b !== null) bytes.push(0x92, b);
      } else if (isAcc(o1)) {
        const rn = parseRn(o2);
        const ri = parseAtRi(o2);
        if (rn !== null) bytes.push(0xe8 + rn);
        else if (ri !== null) bytes.push(0xe6 + ri);
        else if (o2.trim().startsWith('#')) {
          const imm = needImm(o2);
          if (imm !== null) bytes.push(0x74, imm & 0xff);
        } else {
          const d = needDirect(o2);
          if (d !== null) bytes.push(0xe5, d);
        }
      } else if (parseRn(o1) !== null) {
        const rn = parseRn(o1)!;
        if (isAcc(o2)) bytes.push(0xf8 + rn);
        else if (o2.trim().startsWith('#')) {
          const imm = needImm(o2);
          if (imm !== null) bytes.push(0x78 + rn, imm & 0xff);
        } else {
          const d = needDirect(o2);
          if (d !== null) bytes.push(0xa8 + rn, d);
        }
      } else if (parseAtRi(o1) !== null) {
        const ri = parseAtRi(o1)!;
        if (isAcc(o2)) bytes.push(0xf6 + ri);
        else if (o2.trim().startsWith('#')) {
          const imm = needImm(o2);
          if (imm !== null) bytes.push(0x76 + ri, imm & 0xff);
        } else {
          const d = needDirect(o2);
          if (d !== null) bytes.push(0xa6 + ri, d);
        }
      } else {
        // direct, ...
        const dDst = needDirect(o1);
        if (dDst !== null) {
          const rn = parseRn(o2);
          const ri = parseAtRi(o2);
          if (isAcc(o2)) bytes.push(0xf5, dDst);
          else if (rn !== null) bytes.push(0x88 + rn, dDst);
          else if (ri !== null) bytes.push(0x86 + ri, dDst);
          else if (o2.trim().startsWith('#')) {
            const imm = needImm(o2);
            if (imm !== null) bytes.push(0x75, dDst, imm & 0xff);
          } else {
            const dSrc = needDirect(o2);
            if (dSrc !== null) bytes.push(0x85, dSrc, dDst);
          }
        }
      }
    } else if (op === 'DB' || op === 'BYTE') {
      for (const item of operands) {
        const str = parseStringBytes(item);
        if (str) bytes.push(...str);
        else {
          const v = needNum(item, 'byte');
          if (v !== null) bytes.push(v & 0xff);
        }
      }
    } else if (op === 'DW' || op === 'WORD') {
      for (const item of operands) {
        const v = needNum(item, 'word');
        if (v !== null) bytes.push((v >> 8) & 0xff, v & 0xff);
      }
    }

    for (let bi = 0; bi < bytes.length; bi++) {
      if (address + bi < rom.length) {
        rom[address + bi] = bytes[bi] & 0xff;
      } else {
        fail('Program exceeds 4 KB 8051 ROM limit');
        break;
      }
    }

    if (bytes.length > 0) {
      codeSizeBytes += bytes.length;
      listing.push({
        line: lineNum,
        address,
        hexBytes: bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' '),
        source: rawLine,
      });
    }
  }

  return {
    ok: errors.length === 0,
    arch: 'mcs51',
    rom: rom.slice(0, Math.max(pc, 256)),
    codeSizeBytes,
    errors,
    listing,
    lineToAddr,
    addrToLine,
    symbols,
  };
}
