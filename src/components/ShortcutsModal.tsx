import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { PARTS_CATALOG } from '../solver/partsCatalog';
import { formatSI } from '../solver/units';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS: [string, string][] = [
  ['Ctrl+N / Ctrl+O', 'New circuit / Open project JSON'],
  ['Ctrl+S', 'Save project JSON'],
  ['/', 'Focus parts search'],
  ['Space + Drag / Middle Drag', 'Pan schematic canvas'],
  ['Mouse Wheel', 'Zoom centered on cursor'],
  ['F / + / -', 'Fit schematic / Zoom In / Zoom Out'],
  ['R', 'Rotate selected part(s) 90°'],
  ['X / Y', 'Flip selected part(s) H / V'],
  ['Tab (while wiring)', 'Flip wire bend direction'],
  ['Esc', 'Cancel active wire or close dialog'],
  ['Del / Backspace', 'Delete selected parts/wires'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / Redo (50 steps)'],
  ['Ctrl+C / Ctrl+X / Ctrl+V', 'Copy / Cut / Paste selection'],
  ['Ctrl+A', 'Select all parts and wires'],
  ['F5 / F10 / F6', 'Run-Pause / Step 1 ms / Reset'],
  ['?', 'Toggle this shortcuts reference'],
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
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
      aria-labelledby="shortcuts-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1530]/35 p-4"
    >
      <div className="panel-surface flex max-h-[86vh] w-full max-w-2xl flex-col rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4E0F0] px-5 py-3.5">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              Reference
            </div>
            <h2 id="shortcuts-title" className="text-[15px] font-semibold text-[#1B1530]">
              Keyboard Shortcuts &amp; Part Ratings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reference"
            className="rounded-lg p-1 text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <section>
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              Keyboard Shortcuts
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5">
              {SHORTCUTS.map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-2 border-b border-[#F6F5FB] py-1 text-[12px]">
                  <span className="text-[#1B1530]">{desc}</span>
                  <span className="shrink-0 font-mono-num text-[11px] font-medium text-[#6C3BE8]">
                    {keys}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#E4E0F0] bg-[#F6F5FB] px-3.5 py-2.5 text-[11.5px] text-[#6E6A85]">
            <span className="font-semibold text-[#1B1530]">Keyboard &amp; Menu Navigation:</span> Use{' '}
            <span className="font-mono-num text-[#6C3BE8]">ArrowLeft / ArrowRight</span> across the top menu bar,{' '}
            <span className="font-mono-num text-[#6C3BE8]">ArrowUp / ArrowDown</span> inside menus or dock tabs, and{' '}
            <span className="font-mono-num text-[#6C3BE8]">Esc</span> to dismiss any open menu or dialog.
          </section>

          <section>
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              Default Component Ratings
            </h3>
            <table className="mt-2 w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#E4E0F0] text-[10px] uppercase tracking-wider text-[#6E6A85]">
                  <th className="py-1.5 font-semibold">Part</th>
                  <th className="py-1.5 font-semibold">Max I</th>
                  <th className="py-1.5 font-semibold">Max V</th>
                  <th className="py-1.5 font-semibold">Max P</th>
                  <th className="py-1.5 font-semibold">On Failure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F6F5FB]">
                {PARTS_CATALOG.filter((p) => p.type !== 'ground').map((p) => (
                  <tr key={p.type}>
                    <td className="py-1.5 font-medium text-[#1B1530]">{p.name}</td>
                    <td className="py-1.5 font-mono-num text-[#6E6A85]">
                      {p.ratings.maxCurrent ? formatSI(p.ratings.maxCurrent, 'A') : '—'}
                    </td>
                    <td className="py-1.5 font-mono-num text-[#6E6A85]">
                      {p.ratings.maxVoltage ? formatSI(p.ratings.maxVoltage, 'V') : '—'}
                    </td>
                    <td className="py-1.5 font-mono-num text-[#6E6A85]">
                      {p.ratings.maxPower ? formatSI(p.ratings.maxPower, 'W') : '—'}
                    </td>
                    <td className="py-1.5 text-[#6E6A85]">
                      {p.ratings.failureBehavior === 'open'
                        ? 'Open circuit'
                        : p.ratings.failureBehavior === 'short'
                        ? 'Short circuit'
                        : 'Protected'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <div className="flex justify-end border-t border-[#E4E0F0] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#6C3BE8] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#5B2DD0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C3BE8]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
