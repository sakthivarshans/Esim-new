import React from 'react';
import { downloadProjectJson } from '../export/exportProject';
import type { CircuitSchematic } from '../solver/types';

interface Props {
  children: React.ReactNode;
  getSchematic: () => CircuitSchematic;
  onResetStarter?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(_error: Error, _info: React.ErrorInfo): void {
    // State already captures user-facing message via getDerivedStateFromError
  }

  private handleSafeDownload = (): void => {
    const schematic = this.props.getSchematic();
    try {
      downloadProjectJson(schematic);
    } catch {
      // Fallback raw download in case validation throws on a corrupted schematic state
      try {
        const raw = JSON.stringify(schematic, null, 2);
        const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'voltbench-recovery.voltbench.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        // Ignore secondary serialization failures
      }
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-screen w-screen items-center justify-center bg-[#F6F5FB] p-6 text-[#1B1530]"
        >
          <div className="panel-surface max-w-lg rounded-2xl p-6">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E5484D]">
              Application Recovery
            </div>
            <h1 className="mt-1 text-lg font-semibold text-[#1B1530]">
              The workspace encountered an error
            </h1>
            <p className="mt-2 text-[13px] text-[#6E6A85]">
              {this.state.message}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={this.handleSafeDownload}
                className="rounded-lg bg-[#6C3BE8] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#5B2DD0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C3BE8]"
              >
                Download my project
              </button>
              {this.props.onResetStarter && (
                <button
                  type="button"
                  onClick={() => {
                    this.props.onResetStarter?.();
                    this.setState({ hasError: false, message: '' });
                  }}
                  className="rounded-lg border border-[#E4E0F0] bg-white px-4 py-2 text-[13px] font-medium text-[#1B1530] transition-colors hover:bg-[#F6F5FB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C3BE8]"
                >
                  Reset to starter circuit
                </button>
              )}
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="rounded-lg border border-[#E4E0F0] bg-white px-4 py-2 text-[13px] font-medium text-[#1B1530] transition-colors hover:bg-[#F6F5FB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C3BE8]"
              >
                Resume workspace
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
