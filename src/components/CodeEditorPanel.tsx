import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileCode2,
  List,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import { getPresetsForArch } from '../cpu/mcuPrograms';
import { assembleMcs51 } from '../cpu/mcs51Assembler';
import { assembleRv32i } from '../cpu/rv32iAssembler';
import type { AssembleResult, McuArch, McuSnapshot } from '../cpu/types';
import type { ComponentInstance } from '../solver/types';

interface CodeEditorPanelProps {
  mcuComponent: ComponentInstance | null;
  mcuList: ComponentInstance[];
  snapshot?: McuSnapshot;
  isRunning: boolean;
  onSelectMcu: (compId: string) => void;
  onUpdateProgramProp: (compId: string, program: string) => void;
  onUpdateClockProp: (compId: string, clockHz: string) => void;
  onAssemble: (compId: string, program: string) => AssembleResult;
  onStepInstruction: (compId: string) => void;
  onResetMcu: (compId: string) => void;
  onToggleRun: () => void;
  onOpenReference: (arch: McuArch) => void;
}

const RV32I_KW = new Set([
  'ADD', 'SUB', 'AND', 'OR', 'XOR', 'SLL', 'SRL', 'SRA', 'SLT', 'SLTU',
  'ADDI', 'ANDI', 'ORI', 'XORI', 'SLLI', 'SRLI', 'SRAI', 'SLTI', 'SLTIU',
  'LW', 'LH', 'LHU', 'LB', 'LBU', 'SW', 'SH', 'SB',
  'BEQ', 'BNE', 'BLT', 'BGE', 'BLTU', 'BGEU', 'JAL', 'JALR',
  'LUI', 'AUIPC', 'WFI', 'MRET', 'ECALL', 'EBREAK',
  'LI', 'LA', 'MV', 'NOT', 'NEG', 'NOP', 'J', 'JR', 'RET', 'CALL',
  'BEQZ', 'BNEZ', 'BGT', 'BLE', 'BGTU', 'BLEU',
  '.ORG', '.EQU', '.WORD', '.HALF', '.BYTE', '.ASCIZ', '.ASCII', '.TEXT', '.DATA',
]);

const MCS51_KW = new Set([
  'MOV', 'MOVC', 'PUSH', 'POP', 'XCH', 'ADD', 'ADDC', 'SUBB', 'INC', 'DEC',
  'MUL', 'DIV', 'DA', 'ANL', 'ORL', 'XRL', 'CLR', 'CPL', 'SETB',
  'RL', 'RLC', 'RR', 'RRC', 'SWAP', 'AJMP', 'LJMP', 'SJMP', 'JMP',
  'ACALL', 'LCALL', 'RET', 'RETI', 'JZ', 'JNZ', 'JC', 'JNC', 'JB', 'JNB', 'JBC',
  'CJNE', 'DJNZ', 'NOP', 'ORG', 'EQU', 'DB', 'DW', 'END',
]);

function highlightLineTokens(line: string, arch: McuArch): React.ReactNode {
  const kwSet = arch === 'rv32i' ? RV32I_KW : MCS51_KW;
  // Find comment start (; or //) outside quotes
  let commentIdx = -1;
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" || ch === '"') inQ = !inQ;
    if (!inQ && (ch === ';' || (ch === '/' && line[i + 1] === '/'))) {
      commentIdx = i;
      break;
    }
  }
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const parts = codePart.split(/([A-Za-z_.][A-Za-z0-9_.]*:?|\#?0x[0-9a-fA-F]+|\#?[0-9][0-9a-fA-F]*[hHbB]?|'[^']*'|"[^"]*")/g);

  return (
    <>
      {parts.map((tok, i) => {
        if (!tok) return null;
        if (tok.endsWith(':')) {
          return (
            <span key={i} className="text-[#34D399] font-semibold">
              {tok}
            </span>
          );
        }
        const upper = tok.toUpperCase();
        if (kwSet.has(upper)) {
          return (
            <span key={i} className="text-[#A78BFA] font-semibold">
              {tok}
            </span>
          );
        }
        if (tok.startsWith('"') || tok.startsWith("'")) {
          return (
            <span key={i} className="text-[#FDE68A]">
              {tok}
            </span>
          );
        }
        if (/^#?(0x[0-9a-f]+|[0-9][0-9a-f]*[hb]?)$/i.test(tok)) {
          return (
            <span key={i} className="text-[#FCD34D]">
              {tok}
            </span>
          );
        }
        if (/^(x[0-9]{1,2}|zero|ra|sp|gp|tp|t[0-6]|s[0-9]|s1[01]|a[0-7]|r[0-7]|a|b|psw|dptr|p1dir|p1in|p1\.[0-7]|p[0-3]|pwmcon|pwm0|pwm1|adccon|adcl|adch|scon|sbuf|tcon|tmod|th0|tl0|ie|pcon)$/i.test(tok)) {
          return (
            <span key={i} className="text-[#93C5FD]">
              {tok}
            </span>
          );
        }
        return (
          <span key={i} className="text-[#F4F2FA]">
            {tok}
          </span>
        );
      })}
      {commentPart && <span className="text-[#8B84A8] italic">{commentPart}</span>}
    </>
  );
}

export const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({
  mcuComponent,
  mcuList,
  snapshot,
  isRunning,
  onSelectMcu,
  onUpdateProgramProp,
  onUpdateClockProp,
  onAssemble,
  onStepInstruction,
  onResetMcu,
  onToggleRun,
  onOpenReference,
}) => {
  const [showListing, setShowListing] = useState(false);
  const [lastBuildStatus, setLastBuildStatus] = useState<{ compId: string; bytes: number } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const arch: McuArch = mcuComponent?.type === 'mcs51_mcu' ? 'mcs51' : 'rv32i';
  const source = mcuComponent ? String(mcuComponent.props.program ?? '') : '';
  const presets = getPresetsForArch(arch);

  const assembleResult: AssembleResult | null = useMemo(() => {
    if (!mcuComponent) return null;
    return arch === 'mcs51' ? assembleMcs51(source) : assembleRv32i(source);
  }, [mcuComponent, arch, source]);

  const errorByLine = useMemo(() => {
    const map = new Map<number, string>();
    if (assembleResult) {
      for (const e of assembleResult.errors) {
        if (!map.has(e.line)) map.set(e.line, e.message);
      }
    }
    return map;
  }, [assembleResult]);

  if (!mcuComponent) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-[12px] text-[#6E6A85]">
        <FileCode2 className="h-6 w-6 text-[#6C3BE8]/60" />
        <p className="font-medium text-[#1B1530]">No Microcontroller Placed in Circuit</p>
        <p className="max-w-md text-[11px]">
          Drag an <span className="font-semibold text-[#1B1530]">RV32I MCU (RISC)</span> or{' '}
          <span className="font-semibold text-[#1B1530]">8051 MCU (CISC)</span> from the Parts Palette
          or open a microcontroller example from the Examples menu.
        </p>
      </div>
    );
  }

  const lines = source.split('\n');
  const activePcLine = snapshot?.currentLine ?? 0;

  const handleScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const triggerAssemble = () => {
    const res = onAssemble(mcuComponent.id, source);
    if (res.ok) {
      let byteCount = 0;
      for (const l of res.listing) {
        if (l.hexBytes.trim()) {
          byteCount += l.hexBytes.trim().split(/\s+/).length;
        }
      }
      setLastBuildStatus({ compId: mcuComponent.id, bytes: byteCount });
    }
  };

  const focusLine = (lineNum: number) => {
    const ta = textareaRef.current;
    if (!ta) return;
    let offset = 0;
    for (let i = 0; i < lineNum - 1 && i < lines.length; i++) {
      offset += lines[i].length + 1;
    }
    ta.focus();
    ta.setSelectionRange(offset, offset + (lines[lineNum - 1]?.length ?? 0));
    ta.scrollTop = Math.max(0, (lineNum - 4) * 18);
    handleScroll();
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0F0] bg-[#F6F5FB] px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          {mcuList.length > 1 ? (
            <select
              value={mcuComponent.id}
              onChange={(e) => onSelectMcu(e.target.value)}
              aria-label="Select MCU"
              className="rounded-md border border-[#E4E0F0] bg-white px-2 py-1 font-mono-num text-[11px] font-semibold text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
            >
              {mcuList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ref} ({m.type === 'mcs51_mcu' ? '8051' : 'RV32I'})
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#6C3BE8]">
              {mcuComponent.ref} · {arch === 'rv32i' ? 'RV32I RISC' : '8051 CISC'}
            </span>
          )}

          <select
            aria-label="Load assembly preset"
            value=""
            onChange={(e) => {
              const preset = presets.find((p) => p.id === e.target.value);
              if (preset) {
                onUpdateProgramProp(mcuComponent.id, preset.source);
                onAssemble(mcuComponent.id, preset.source);
              }
            }}
            className="rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
          >
            <option value="" disabled>
              Load Preset Program...
            </option>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="MCU Clock Frequency"
            value={String(mcuComponent.props.clockHz ?? '10000')}
            onChange={(e) => onUpdateClockProp(mcuComponent.id, e.target.value)}
            className="rounded-md border border-[#E4E0F0] bg-white px-2 py-1 font-mono-num text-[11px] text-[#1B1530] focus:border-[#6C3BE8] focus:outline-none"
          >
            <option value="100">100 Hz</option>
            <option value="1000">1 kHz</option>
            <option value="10000">10 kHz</option>
            <option value="100000">100 kHz</option>
            <option value="1000000">1 MHz</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          {assembleResult && (
            <span
              className={`flex items-center gap-1 rounded px-2 py-0.5 font-mono-num text-[10.5px] font-semibold ${
                assembleResult.ok
                  ? 'bg-[#EFFAF5] text-[#158457]'
                  : 'bg-[#FDF2F2] text-[#E5484D]'
              }`}
            >
              {assembleResult.ok ? (
                <>
                  <CheckCircle2 className="h-3 w-3" />
                  {lastBuildStatus?.compId === mcuComponent.id
                    ? `OK (${lastBuildStatus.bytes} B)`
                    : 'Ready'}
                </>
              ) : (
                <>
                  <AlertCircle className="h-3 w-3" />
                  {assembleResult.errors.length} error{assembleResult.errors.length > 1 ? 's' : ''}
                </>
              )}
            </span>
          )}

          <button
            type="button"
            onClick={triggerAssemble}
            className="rounded-md bg-[#6C3BE8] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#5B2DD0]"
          >
            Assemble
          </button>

          <button
            type="button"
            onClick={onToggleRun}
            title={isRunning ? 'Pause Simulation' : 'Run Simulation'}
            className="flex items-center gap-1 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
          >
            {isRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {isRunning ? 'Pause' : 'Run'}
          </button>

          <button
            type="button"
            onClick={() => onStepInstruction(mcuComponent.id)}
            title="Step one CPU instruction"
            className="flex items-center gap-1 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
          >
            <StepForward className="h-3 w-3" />
            Step Inst
          </button>

          <button
            type="button"
            onClick={() => onResetMcu(mcuComponent.id)}
            title="Reset MCU Core (PC = 0)"
            className="flex items-center gap-1 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>

          <button
            type="button"
            onClick={() => setShowListing((v) => !v)}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
              showListing
                ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                : 'border-[#E4E0F0] bg-white text-[#1B1530] hover:border-[#6C3BE8]'
            }`}
          >
            <List className="h-3 w-3" />
            Listing
          </button>

          <button
            type="button"
            onClick={() => onOpenReference(arch)}
            className="flex items-center gap-1 rounded-md border border-[#E4E0F0] bg-white px-2 py-1 text-[11px] font-medium text-[#1B1530] hover:border-[#6C3BE8] hover:text-[#6C3BE8]"
          >
            <BookOpen className="h-3 w-3" />
            Reference
          </button>
        </div>
      </div>

      {/* Editor + Optional Listing Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Dark #1B1530 Code Editor */}
        <div className="relative flex min-w-0 flex-1 bg-[#1B1530] font-mono-num text-[12px] leading-[18px]">
          {/* Gutter */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-12 shrink-0 select-none overflow-hidden border-r border-white/10 bg-[#151026] py-2 text-right text-[11px] text-[#8B84A8]"
          >
            {lines.map((_, idx) => {
              const lineNo = idx + 1;
              const isPc = activePcLine === lineNo;
              const hasErr = errorByLine.has(lineNo);
              return (
                <div
                  key={lineNo}
                  className={`flex h-[18px] items-center justify-end gap-1 pr-2 ${
                    hasErr
                      ? 'bg-[#E5484D]/25 text-[#FCA5A5]'
                      : isPc
                      ? 'bg-[#6C3BE8]/35 text-white font-bold'
                      : ''
                  }`}
                >
                  {isPc && <span className="text-[9px] text-[#34D399]">▶</span>}
                  {hasErr && !isPc && <span className="text-[9px] text-[#E5484D]">●</span>}
                  <span>{lineNo}</span>
                </div>
              );
            })}
          </div>

          {/* Synchronized highlight overlay + editable textarea */}
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <pre
              ref={preRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre px-3 py-2 font-mono-num text-[12px] leading-[18px]"
            >
              {lines.map((line, idx) => {
                const lineNo = idx + 1;
                const isPc = activePcLine === lineNo;
                const hasErr = errorByLine.has(lineNo);
                return (
                  <div
                    key={lineNo}
                    className={`min-h-[18px] ${
                      hasErr
                        ? 'bg-[#E5484D]/18'
                        : isPc
                        ? 'bg-[#6C3BE8]/25'
                        : ''
                    }`}
                  >
                    {line.length > 0 ? highlightLineTokens(line, arch) : ' '}
                  </div>
                );
              })}
            </pre>

            <textarea
              ref={textareaRef}
              value={source}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="Assembly code editor"
              onScroll={handleScroll}
              onChange={(e) => onUpdateProgramProp(mcuComponent.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const s = el.selectionStart;
                  const end = el.selectionEnd;
                  const nextVal = source.slice(0, s) + '        ' + source.slice(end);
                  onUpdateProgramProp(mcuComponent.id, nextVal);
                  requestAnimationFrame(() => {
                    el.selectionStart = el.selectionEnd = s + 8;
                  });
                }
              }}
              className="thin-scroll relative z-10 h-full w-full resize-none bg-transparent px-3 py-2 font-mono-num text-[12px] leading-[18px] text-transparent caret-white selection:bg-[#6C3BE8]/45 focus:outline-none whitespace-pre overflow-auto"
            />
          </div>
        </div>

        {/* Listing Split View */}
        {showListing && assembleResult && (
          <div className="thin-scroll w-[360px] shrink-0 overflow-y-auto border-l border-[#E4E0F0] bg-[#FFFFFF] p-2 font-mono-num text-[10.5px]">
            <div className="mb-1.5 flex items-center justify-between border-b border-[#E4E0F0] pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              <span>Assembler Listing</span>
              <span>PC = 0x{(snapshot?.pc ?? 0).toString(16).padStart(4, '0').toUpperCase()}</span>
            </div>
            <table className="w-full border-collapse">
              <tbody>
                {assembleResult.listing
                  .filter((row) => row.hexBytes.trim().length > 0)
                  .map((row) => {
                    const isPcRow = snapshot && row.address === snapshot.pc;
                    return (
                      <tr
                        key={`${row.line}-${row.address}`}
                        onClick={() => focusLine(row.line)}
                        className={`cursor-pointer border-b border-[#E4E0F0]/60 ${
                          isPcRow ? 'bg-[#EFEAFD] text-[#6C3BE8] font-semibold' : 'hover:bg-[#F6F5FB]'
                        }`}
                      >
                        <td className="px-1 py-0.5 text-[#6E6A85]">
                          0x{row.address.toString(16).padStart(4, '0').toUpperCase()}
                        </td>
                        <td className="px-1 py-0.5 text-[#1B1530] whitespace-nowrap">
                          {row.hexBytes}
                        </td>
                        <td className="truncate max-w-[160px] px-1 py-0.5 text-[#6E6A85]">
                          {row.source.trim()}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assembler Errors Bar */}
      {assembleResult && assembleResult.errors.length > 0 && (
        <div className="thin-scroll max-h-[56px] overflow-y-auto border-t border-[#E5484D]/35 bg-[#FDF2F2] px-3 py-1">
          {assembleResult.errors.map((err, i) => (
            <button
              key={i}
              type="button"
              onClick={() => focusLine(err.line)}
              className="flex w-full items-center gap-2 text-left font-mono-num text-[11px] text-[#E5484D] hover:underline"
            >
              <span className="font-semibold">Line {err.line}:</span>
              <span className="text-[#1B1530]">{err.message}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
