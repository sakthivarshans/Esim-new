import React, { useEffect, useRef, useState } from 'react';
import { Send, Terminal, Trash2 } from 'lucide-react';
import type { McuSnapshot } from '../cpu/types';
import type { ComponentInstance } from '../solver/types';

interface UartConsolePanelProps {
  mcuComponent: ComponentInstance | null;
  mcuList: ComponentInstance[];
  snapshot?: McuSnapshot;
  onSelectMcu: (compId: string) => void;
  onSendRx: (compId: string, text: string) => void;
}

export const UartConsolePanel: React.FC<UartConsolePanelProps> = ({
  mcuComponent,
  mcuList,
  snapshot,
  onSelectMcu,
  onSendRx,
}) => {
  const [rxDraft, setRxDraft] = useState('');
  const [lineEnding, setLineEnding] = useState<'none' | 'lf' | 'crlf'>('lf');
  const [hexView, setHexView] = useState(false);
  const [clearOffset, setClearOffset] = useState(0);
  const logRef = useRef<HTMLPreElement | null>(null);

  const rawText = snapshot?.uartTxText ?? '';
  const visibleText = rawText.slice(clearOffset);

  useEffect(() => {
    setClearOffset(0);
  }, [mcuComponent?.id]);

  useEffect(() => {
    if (clearOffset > rawText.length) {
      setClearOffset(0);
    }
  }, [rawText.length, clearOffset]);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [visibleText]);

  if (!mcuComponent) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-[12px] text-[#6E6A85]">
        <Terminal className="h-6 w-6 text-[#6C3BE8]/60" />
        <p className="font-medium text-[#1B1530]">No Microcontroller Placed</p>
        <p className="max-w-md text-[11px]">
          Place an RV32I or 8051 MCU to view its UART TX serial stream and send UART RX bytes.
        </p>
      </div>
    );
  }

  const formattedOutput = hexView
    ? Array.from(visibleText)
        .map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase())
        .join(' ')
    : visibleText;

  const submitRx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxDraft && lineEnding === 'none') return;
    const suffix = lineEnding === 'crlf' ? '\r\n' : lineEnding === 'lf' ? '\n' : '';
    onSendRx(mcuComponent.id, rxDraft + suffix);
    setRxDraft('');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-[#E4E0F0] bg-[#F6F5FB] px-3 py-1.5">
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
              {mcuComponent.ref} · UART Console
            </span>
          )}
          <span className="font-mono-num text-[11px] text-[#6E6A85]">
            {visibleText.length} byte{visibleText.length === 1 ? '' : 's'} received from TX
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHexView((h) => !h)}
            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              hexView
                ? 'border-[#6C3BE8] bg-[#EFEAFD] text-[#6C3BE8]'
                : 'border-[#E4E0F0] bg-white text-[#1B1530] hover:border-[#6C3BE8]'
            }`}
          >
            {hexView ? 'HEX' : 'ASCII'}
          </button>
          <button
            type="button"
            onClick={() => setClearOffset(rawText.length)}
            className="flex items-center gap-1 rounded-md border border-[#E4E0F0] bg-white px-2 py-0.5 text-[11px] text-[#6E6A85] hover:border-[#6C3BE8] hover:text-[#1B1530]"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
      </div>

      {/* Output terminal */}
      <pre
        ref={logRef}
        className="thin-scroll min-h-0 flex-1 overflow-y-auto bg-[#1B1530] p-3 font-mono-num text-[12px] leading-relaxed text-[#F4F2FA] whitespace-pre-wrap"
      >
        {formattedOutput || (
          <span className="text-[#8B84A8]">
            Waiting for bytes written to {mcuComponent.type === 'mcs51_mcu' ? 'SBUF' : 'UART_TX (0x40000030)'}...
          </span>
        )}
      </pre>

      {/* RX Input bar */}
      <form
        onSubmit={submitRx}
        className="flex items-center gap-2 border-t border-[#E4E0F0] bg-white px-3 py-1.5"
      >
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6A85]">
          RX Input
        </span>
        <input
          type="text"
          value={rxDraft}
          onChange={(e) => setRxDraft(e.target.value)}
          placeholder={`Send ASCII bytes to ${mcuComponent.type === 'mcs51_mcu' ? 'SBUF' : 'UART_RX'}...`}
          className="min-w-0 flex-1 rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2.5 py-1 font-mono-num text-[11.5px] text-[#1B1530] placeholder-[#6E6A85] focus:border-[#6C3BE8] focus:bg-white focus:outline-none"
        />
        <select
          aria-label="UART line ending"
          value={lineEnding}
          onChange={(e) => setLineEnding(e.target.value as 'none' | 'lf' | 'crlf')}
          className="rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-2 py-1 font-mono-num text-[11px] text-[#1B1530]"
        >
          <option value="none">No NL</option>
          <option value="lf">\n</option>
          <option value="crlf">\r\n</option>
        </select>
        <button
          type="submit"
          className="flex items-center gap-1 rounded-lg bg-[#6C3BE8] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#5B2DD0]"
        >
          <Send className="h-3 w-3" />
          Send
        </button>
      </form>
    </div>
  );
};
