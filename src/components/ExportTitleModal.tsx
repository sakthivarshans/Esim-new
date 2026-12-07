import React, { useState } from 'react';
import { X } from 'lucide-react';

interface ExportTitleModalProps {
  format: 'png' | 'svg';
  initialProjectName: string;
  initialStudentName: string;
  onConfirm: (projectName: string, studentName: string) => void;
  onClose: () => void;
}

export const ExportTitleModal: React.FC<ExportTitleModalProps> = ({
  format,
  initialProjectName,
  initialStudentName,
  onConfirm,
  onClose,
}) => {
  const [projectName, setProjectName] = useState(initialProjectName);
  const [studentName, setStudentName] = useState(initialStudentName);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(projectName.trim() || 'Untitled Circuit', studentName.trim());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1530]/35 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="panel-surface w-full max-w-md rounded-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#E4E0F0] px-5 py-3.5">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              Title Strip Details
            </div>
            <h2 id="export-title" className="text-[15px] font-semibold text-[#1B1530]">
              Export Schematic ({format.toUpperCase()})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="rounded-lg p-1 text-[#6E6A85] hover:bg-[#F6F5FB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6A85]">
              Project Name
            </label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              autoFocus
              className="mt-1 w-full rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-3 py-1.5 text-[13px] text-[#1B1530] focus:border-[#6C3BE8] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6A85]">
              Student Name
            </label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-3 py-1.5 text-[13px] text-[#1B1530] placeholder-[#6E6A85]/70 focus:border-[#6C3BE8] focus:bg-white focus:outline-none"
            />
          </div>
          <p className="text-[11px] text-[#6E6A85]">
            Exports the current schematic view with active overlays and a title strip showing project, student, and date.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E4E0F0] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E4E0F0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#1B1530] hover:bg-[#F6F5FB]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#6C3BE8] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#5B2DD0]"
          >
            Download {format.toUpperCase()}
          </button>
        </div>
      </form>
    </div>
  );
};
