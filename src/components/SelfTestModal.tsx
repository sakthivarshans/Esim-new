import React, { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { triggerBlobDownload } from '../export/exportProject';
import {
  formatSelfTestReportText,
  inferStageLabel,
  SelfTestCaseResult,
} from '../solver/selfTest';

interface SelfTestModalProps {
  results: SelfTestCaseResult[];
  onRerun: () => void;
  onClose: () => void;
}

export const SelfTestModal: React.FC<SelfTestModalProps> = ({
  results,
  onRerun,
  onClose,
}) => {
  const passedCount = results.filter((r) => r.passed).length;
  const allPassed = passedCount === results.length && results.length > 0;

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

  const handleDownloadReport = () => {
    const text = formatSelfTestReportText(results);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, 'voltbench-selftest-report.txt');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="selftest-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B1530]/35 p-4"
    >
      <div className="panel-surface flex max-h-[86vh] w-full max-w-3xl flex-col rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4E0F0] px-5 py-3.5">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
              Headless Verification · Stages 1–7
            </div>
            <h2 id="selftest-title" className="text-[15px] font-semibold text-[#1B1530]">
              Built-in Solver &amp; Platform Self-Test Suite
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`rounded-md border px-2.5 py-1 font-mono-num text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                allPassed
                  ? 'border-[#1FA971]/40 bg-[#EFFAF5] text-[#158457]'
                  : 'border-[#E5484D]/40 bg-[#FDF2F2] text-[#E5484D]'
              }`}
            >
              {passedCount}/{results.length} {allPassed ? 'ALL PASSED' : 'FAILURES DETECTED'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close self-test modal"
              className="rounded-lg p-1 text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="thin-scroll flex-1 divide-y divide-[#E4E0F0] overflow-y-auto px-5 py-2">
          {results.map((r) => (
            <div key={r.id} className="py-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0 font-mono-num text-[11px] font-semibold text-[#6E6A85]">
                    {r.id}
                  </span>
                  <span className="shrink-0 rounded border border-[#E4E0F0] bg-[#F6F5FB] px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-[#6E6A85]">
                    {inferStageLabel(r)}
                  </span>
                  <span className="truncate text-[13px] font-semibold text-[#1B1530]">
                    {r.name}
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-semibold ${
                    r.passed
                      ? 'border-[#1FA971]/40 bg-[#EFFAF5] text-[#158457]'
                      : 'border-[#E5484D]/40 bg-[#FDF2F2] text-[#E5484D]'
                  }`}
                >
                  {r.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-3 text-[12px]">
                <div className="rounded-lg bg-[#F6F5FB] px-2.5 py-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                    Measured
                  </div>
                  <div className="mt-0.5 font-mono-num text-[11px] text-[#1B1530]">
                    {r.measured}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F6F5FB] px-2.5 py-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                    Expected
                  </div>
                  <div className="mt-0.5 font-mono-num text-[11px] text-[#1B1530]">
                    {r.expected}
                  </div>
                </div>
              </div>
              {r.detail && (
                <div className="mt-1 text-[11px] text-[#6E6A85]">{r.detail}</div>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#E4E0F0] px-5 py-3">
          <button
            type="button"
            onClick={handleDownloadReport}
            className="flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#E4E0F0] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#1B1530] hover:bg-[#F6F5FB] hover:text-[#6C3BE8] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Report (.txt)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRerun}
              className="whitespace-nowrap shrink-0 rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] px-3.5 py-1.5 text-[12px] font-medium text-[#1B1530] hover:bg-[#EFEAFD] hover:text-[#6C3BE8] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
            >
              Re-run Self-Test
            </button>
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap shrink-0 rounded-lg bg-[#6C3BE8] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#5B2DD0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C3BE8]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
