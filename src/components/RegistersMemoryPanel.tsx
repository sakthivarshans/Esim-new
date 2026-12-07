import React, { useState } from 'react';
import { Cpu } from 'lucide-react';
import type { McuSnapshot } from '../cpu/types';
import type { ComponentInstance } from '../solver/types';

interface RegistersMemoryPanelProps {
  mcuComponent: ComponentInstance | null;
  mcuList: ComponentInstance[];
  snapshot?: McuSnapshot;
  onSelectMcu: (compId: string) => void;
}

type MemorySubTab = 'ram' | 'rom' | 'mmio';

function formatHex(val: number, widthBits: 8 | 16 | 32): string {
  const digits = widthBits / 4;
  return '0x' + ((val >>> 0).toString(16).padStart(digits, '0').toUpperCase());
}

export const RegistersMemoryPanel: React.FC<RegistersMemoryPanelProps> = ({
  mcuComponent,
  mcuList,
  snapshot,
  onSelectMcu,
}) => {
  const [memTab, setMemTab] = useState<MemorySubTab>('ram');

  if (!mcuComponent || !snapshot) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-[12px] text-[#6E6A85]">
        <Cpu className="h-6 w-6 text-[#6C3BE8]/60" />
        <p className="font-medium text-[#1B1530]">No Active Microcontroller State</p>
        <p className="max-w-md text-[11px]">
          {mcuComponent
            ? 'Wire VCC and GND to a power source and press Run or Step to inspect live registers and memory.'
            : 'Place an RV32I or 8051 MCU in the schematic to inspect its registers, flags, RAM, Flash, and SFRs.'}
        </p>
      </div>
    );
  }

  const changedRamSet = new Set(snapshot.changedRamAddrs);
  const memBytes = memTab === 'rom' ? snapshot.romPreview : snapshot.ramPreview;
  const rows: number[] = [];
  for (let offset = 0; offset < memBytes.length; offset += 16) {
    rows.push(offset);
  }
  const baseAddr =
    memTab === 'rom'
      ? 0x0000
      : snapshot.arch === 'rv32i'
      ? 0x20000000
      : 0x0000;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top Status & Flags Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0F0] bg-[#F6F5FB] px-3 py-1.5">
        <div className="flex items-center gap-2">
          {mcuList.length > 1 ? (
            <select
              value={mcuComponent.id}
              onChange={(e) => onSelectMcu(e.target.value)}
              className="rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#1B1530]"
            >
              {mcuList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ref}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#6C3BE8]">
              {mcuComponent.ref} · {snapshot.arch.toUpperCase()}
            </span>
          )}

          <span className="font-mono-num text-[11px] text-[#1B1530]">
            PC: <strong className="text-[#6C3BE8]">0x{snapshot.pc.toString(16).padStart(4, '0').toUpperCase()}</strong>
          </span>
          <span className="font-mono-num text-[11px] text-[#6E6A85]">
            Line: {snapshot.currentLine || '—'}
          </span>
          <span className="font-mono-num text-[11px] text-[#6E6A85]">
            Cycles: <strong className="text-[#1B1530]">{snapshot.cycles}</strong>
          </span>
          <span className="font-mono-num text-[11px] text-[#6E6A85]">
            VCC: <strong className="text-[#1B1530]">{snapshot.vccVoltage.toFixed(2)} V</strong>
          </span>
        </div>

        {/* Status Flags */}
        <div className="flex items-center gap-1">
          {snapshot.flags.map((f) => {
            const on = Boolean(f.value);
            const isWarn = (f.name === 'BOR' || f.name === 'SLEEP') && on;
            return (
              <span
                key={f.name}
                className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-semibold ${
                  on
                    ? isWarn
                      ? 'border-[#E8A317]/50 bg-[#FEF9EC] text-[#B57B0A]'
                      : 'border-[#6C3BE8]/40 bg-[#EFEAFD] text-[#6C3BE8]'
                    : 'border-[#E4E0F0] bg-white text-[#9C96B0]'
                }`}
              >
                {f.name}={on ? '1' : '0'}
              </span>
            );
          })}
        </div>
      </div>

      {/* Split Columns: Registers | Memory Hex View */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Registers */}
        <div className="thin-scroll w-[44%] shrink-0 overflow-y-auto border-r border-[#E4E0F0] bg-white p-2">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
            Core Registers
          </div>
          <div className="grid grid-cols-2 gap-1">
            {snapshot.registers.map((reg) => (
              <div
                key={reg.name}
                className={`flex items-center justify-between rounded-md border px-2 py-1 font-mono-num text-[11px] transition-colors ${
                  reg.changed
                    ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8] font-semibold'
                    : 'border-[#E4E0F0] bg-[#F6F5FB]/70 text-[#1B1530]'
                }`}
              >
                <span className="text-[10.5px]">
                  <span className="font-semibold">{reg.name}</span>
                  {reg.alias && (
                    <span className="ml-1 text-[9.5px] text-[#6E6A85]">({reg.alias})</span>
                  )}
                </span>
                <span>{formatHex(reg.value, reg.widthBits)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Memory & Peripherals */}
        <div className="flex min-w-0 flex-1 flex-col bg-white">
          <div className="flex items-center justify-between border-b border-[#E4E0F0] px-3 py-1">
            <div className="flex items-center gap-1">
              {(['ram', 'rom', 'mmio'] as MemorySubTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMemTab(t)}
                  className={`rounded px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider ${
                    memTab === t
                      ? 'bg-[#EFEAFD] text-[#6C3BE8]'
                      : 'text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530]'
                  }`}
                >
                  {t === 'ram' ? 'RAM' : t === 'rom' ? 'Flash / ROM' : snapshot.arch === 'rv32i' ? 'MMIO Regs' : 'SFRs'}
                </button>
              ))}
            </div>
            <span className="font-mono-num text-[10px] text-[#6E6A85]">
              GPIO DIR={snapshot.gpioDir.toString(2).padStart(8, '0')} · OUT=0x{snapshot.gpioOut.toString(16).padStart(2, '0').toUpperCase()}
            </span>
          </div>

          <div className="thin-scroll flex-1 overflow-y-auto p-2 font-mono-num text-[11px]">
            {memTab === 'mmio' ? (
              <div className="grid grid-cols-2 gap-1.5">
                {snapshot.sfrOrMmioPreview.map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center justify-between rounded-md border px-2 py-1 ${
                      item.changed
                        ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8] font-semibold'
                        : 'border-[#E4E0F0] bg-[#F6F5FB]/60 text-[#1B1530]'
                    }`}
                  >
                    <span className="text-[10.5px]">
                      {item.label}{' '}
                      <span className="text-[9.5px] text-[#6E6A85]">
                        (0x{item.addr.toString(16).toUpperCase()})
                      </span>
                    </span>
                    <span>
                      0x{(item.value >>> 0).toString(16).padStart(snapshot.arch === 'rv32i' ? 8 : 2, '0').toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-0.5">
                {rows.map((offset) => {
                  const rowAddr = baseAddr + offset;
                  const ascii: string[] = [];
                  return (
                    <div
                      key={offset}
                      className="flex items-center gap-2 rounded px-1.5 py-0.5 hover:bg-[#F6F5FB]"
                    >
                      <span className="w-[74px] shrink-0 text-[#6C3BE8] font-semibold">
                        {rowAddr.toString(16).padStart(snapshot.arch === 'rv32i' ? 8 : 4, '0').toUpperCase()}
                      </span>
                      <div className="flex flex-1 flex-wrap gap-x-1">
                        {Array.from({ length: 16 }, (_, j) => {
                          const idx = offset + j;
                          if (idx >= memBytes.length) return null;
                          const b = memBytes[idx];
                          ascii.push(b >= 32 && b <= 126 ? String.fromCharCode(b) : '.');
                          const isChanged = memTab === 'ram' && changedRamSet.has(idx);
                          return (
                            <span
                              key={j}
                              className={`rounded px-0.5 ${
                                isChanged
                                  ? 'bg-[#6C3BE8] text-white font-semibold'
                                  : b !== 0
                                  ? 'text-[#1B1530]'
                                  : 'text-[#9C96B0]'
                              }`}
                            >
                              {b.toString(16).padStart(2, '0').toUpperCase()}
                            </span>
                          );
                        })}
                      </div>
                      <span className="hidden w-[112px] shrink-0 truncate border-l border-[#E4E0F0] pl-2 text-[#6E6A85] sm:inline">
                        {ascii.join('')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
