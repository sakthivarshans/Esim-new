import React from 'react';
import { X } from 'lucide-react';
import { PARTS_CATALOG } from '../solver/partsCatalog';
import { formatSI } from '../solver/units';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS: [string, string][] = [
  ['/', 'Focus parts search'],
  ['Space + Drag / Middle Drag', 'Pan schematic canvas'],
  ['Mouse Wheel', 'Zoom centered on cursor'],
  ['F', 'Fit schematic to viewport'],
  ['R', 'Rotate selected part(s) 90°'],
  ['X / Y', 'Flip selected part(s) H / V'],
  ['Tab (while wiring)', 'Flip wire bend direction'],
  ['Esc (while wiring)', 'Cancel active wire'],
  ['Del / Backspace', 'Delete selected parts/wires'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / Redo (50 steps)'],
  ['Ctrl+C / Ctrl+V', 'Copy / Paste selection'],
  ['Ctrl+A', 'Select all parts and wires'],
  ['F5 / F10 / F6', 'Run-Pause / Step / Reset'],
  ['Ctrl+S / Ctrl+O', 'Save / Open project JSON'],
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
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
            className="rounded-lg p-1 text-[#6E6A85] hover:bg-[#F6F5FB]"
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
                <div key={keys} className="flex items-center justify-between border-b border-[#F6F5FB] py-1 text-[12px]">
                  <span className="text-[#1B1530]">{desc}</span>
                  <span className="font-mono-num text-[11px] font-medium text-[#6C3BE8]">
                    {keys}
                  </span>
                </div>
              ))}
            </div>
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
            className="rounded-lg bg-[#6C3BE8] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#5B2DD0]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
