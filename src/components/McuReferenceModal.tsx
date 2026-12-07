import React, { useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { MCS51_REFERENCE, RV32I_REFERENCE } from '../cpu/mcuPrograms';
import type { McuArch } from '../cpu/types';

interface McuReferenceModalProps {
  initialArch: McuArch;
  onClose: () => void;
}

export const McuReferenceModal: React.FC<McuReferenceModalProps> = ({
  initialArch,
  onClose,
}) => {
  const [arch, setArch] = useState<McuArch>(initialArch);
  const sections = arch === 'rv32i' ? RV32I_REFERENCE : MCS51_REFERENCE;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcu-ref-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1530]/40 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="panel-surface flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl overflow-hidden bg-white">
        <div className="flex items-center justify-between border-b border-[#E4E0F0] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#6C3BE8]" aria-hidden="true" />
            <h2 id="mcu-ref-title" className="text-[14px] font-semibold text-[#1B1530]">
              Microcontroller Assembly &amp; Register Reference
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div role="tablist" aria-label="MCU Architecture" className="flex rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] p-0.5">
              <button
                type="button"
                role="tab"
                aria-selected={arch === 'rv32i'}
                onClick={() => setArch('rv32i')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#6C3BE8] ${
                  arch === 'rv32i'
                    ? 'bg-[#6C3BE8] text-white'
                    : 'text-[#6E6A85] hover:text-[#1B1530]'
                }`}
              >
                RISC-V (RV32I)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={arch === 'mcs51'}
                onClick={() => setArch('mcs51')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#6C3BE8] ${
                  arch === 'mcs51'
                    ? 'bg-[#6C3BE8] text-white'
                    : 'text-[#6E6A85] hover:text-[#1B1530]'
                }`}
              >
                8051 (CISC)
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reference"
              className="rounded-lg p-1.5 text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="thin-scroll flex-1 space-y-5 overflow-y-auto p-5 text-[12px]">
          {/* Hardware Pinout & Electrical Characteristics */}
          <section className="rounded-xl border border-[#E4E0F0] bg-[#F6F5FB] p-3.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6C3BE8]">
              Electrical Model & Co-Simulation Rules
            </h3>
            <ul className="mt-2 space-y-1 text-[11.5px] text-[#1B1530]">
              <li>
                <span className="font-semibold">Supply & Brown-Out Reset:</span> Connect{' '}
                <code className="font-mono-num">VCC</code> and <code className="font-mono-num">GND</code>. Core holds reset if{' '}
                <code className="font-mono-num">VCC &lt; 2.7 V</code> (default BOR) and burns if{' '}
                <code className="font-mono-num">VCC &gt; 6.0 V</code>.
              </li>
              <li>
                <span className="font-semibold">GPIO Output Impedance:</span> Configured output pins drive through{' '}
                <code className="font-mono-num">100 Ω</code> internal resistance connected directly to the real{' '}
                <code className="font-mono-num">VCC</code> or <code className="font-mono-num">GND</code> nodes (LEDs still need series resistors to avoid overcurrent).
              </li>
              <li>
                <span className="font-semibold">Per-Pin Current Limit:</span> Each GPIO pin fails open-circuit permanently if sustained pin current exceeds{' '}
                <code className="font-mono-num">25 mA</code>.
              </li>
              <li>
                <span className="font-semibold">ADC & Interrupts:</span> <code className="font-mono-num">ADC0</code> / <code className="font-mono-num">ADC1</code> sample real node voltage relative to <code className="font-mono-num">VCC</code> (10-bit <code className="font-mono-num">0..1023</code>). Sleep (<code className="font-mono-num">WFI</code> / <code className="font-mono-num">PCON.IDL</code>) fast-forwards simulated time until Timer, UART, or <code className="font-mono-num">INT0 (P4)</code> wakes the CPU.
              </li>
            </ul>
          </section>

          {sections.map((sec) => (
            <section key={sec.title}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                {sec.title}
              </h3>
              <div className="overflow-hidden rounded-xl border border-[#E4E0F0]">
                <table className="w-full border-collapse text-left">
                  <tbody className="divide-y divide-[#E4E0F0]">
                    {sec.rows.map((r, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F6F5FB]/60'}>
                        <td className="w-[30%] px-3 py-2 font-mono-num text-[11px] font-semibold text-[#6C3BE8] align-top">
                          {r.col1}
                        </td>
                        <td className="w-[40%] px-3 py-2 font-mono-num text-[11px] text-[#1B1530] align-top">
                          {r.col2}
                        </td>
                        <td className="w-[30%] px-3 py-2 text-[11px] text-[#6E6A85] align-top">
                          {r.col3}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
