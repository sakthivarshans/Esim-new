import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Maximize2, Minimize2, Trash2 } from 'lucide-react';
import type { AssembleResult, McuArch, McuSnapshot } from '../cpu/types';
import type { ComponentInstance, ProbeTarget, SimEvent } from '../solver/types';
import { CodeEditorPanel } from './CodeEditorPanel';
import { LogicAnalyzerPanel } from './LogicAnalyzerPanel';
import { RegistersMemoryPanel } from './RegistersMemoryPanel';
import { ScopeBufferData, ScopePanel } from './ScopePanel';
import { UartConsolePanel } from './UartConsolePanel';

export type BottomDockTab = 'scope' | 'logic' | 'code' | 'registers' | 'uart' | 'events';

interface BottomDockProps {
  activeTab: BottomDockTab;
  isOpen: boolean;
  events: SimEvent[];
  scopeBufferRef: React.MutableRefObject<ScopeBufferData>;
  scopeRevision: number;
  probeTargets: ProbeTarget[];
  isRunning: boolean;
  mcuComponents: ComponentInstance[];
  activeMcuComponent: ComponentInstance | null;
  activeMcuSnapshot?: McuSnapshot;
  onChangeTab: (tab: BottomDockTab) => void;
  onToggleOpen: () => void;
  onClearEvents: () => void;
  onClearScope: () => void;
  onSelectComponent: (componentId: string) => void;
  onSelectMcu: (compId: string) => void;
  onUpdateMcuProgram: (compId: string, program: string) => void;
  onUpdateMcuClock: (compId: string, clockHz: string) => void;
  onAssembleMcu: (compId: string, program: string) => AssembleResult;
  onStepMcuInstruction: (compId: string) => void;
  onResetMcu: (compId: string) => void;
  onToggleRun: () => void;
  onOpenMcuReference: (arch: McuArch) => void;
  onSendUartRx: (compId: string, text: string) => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTab,
  isOpen,
  events,
  scopeBufferRef,
  scopeRevision,
  probeTargets,
  isRunning,
  mcuComponents,
  activeMcuComponent,
  activeMcuSnapshot,
  onChangeTab,
  onToggleOpen,
  onClearEvents,
  onClearScope,
  onSelectComponent,
  onSelectMcu,
  onUpdateMcuProgram,
  onUpdateMcuClock,
  onAssembleMcu,
  onStepMcuInstruction,
  onResetMcu,
  onToggleRun,
  onOpenMcuReference,
  onSendUartRx,
}) => {
  const [expanded, setExpanded] = useState(false);

  const tabButton = (tab: BottomDockTab, label: string, badgeCount?: number) => (
    <button
      key={tab}
      type="button"
      onClick={() => {
        onChangeTab(tab);
        if (!isOpen) onToggleOpen();
      }}
      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
        activeTab === tab
          ? 'bg-[#EFEAFD] text-[#6C3BE8]'
          : 'text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530]'
      }`}
    >
      <span>{label}</span>
      {badgeCount !== undefined && badgeCount > 0 && (
        <span className="rounded bg-white/80 px-1 font-mono-num text-[10px]">
          {badgeCount}
        </span>
      )}
    </button>
  );

  const canExpand = activeTab !== 'events';
  const dockHeightClass = expanded ? 'h-[360px]' : 'h-[245px]';

  return (
    <section
      aria-label="Instruments, Code, and Events Dock"
      className="panel-surface shrink-0 rounded-2xl overflow-hidden"
    >
      {/* Dock Header Tab Strip */}
      <div className="flex h-9 items-center justify-between border-b border-[#E4E0F0] px-3">
        <div className="flex items-center gap-1">
          {tabButton('scope', 'Scope')}
          {tabButton('logic', 'Logic Analyzer')}
          {tabButton('code', 'Code Editor', mcuComponents.length > 0 ? mcuComponents.length : undefined)}
          {tabButton('registers', 'Registers & Mem')}
          {tabButton('uart', 'UART', activeMcuSnapshot?.uartTxText.length)}
          {tabButton('events', 'Events', events.length)}
        </div>

        <div className="flex items-center gap-1.5">
          {activeTab === 'events' && events.length > 0 && (
            <button
              type="button"
              onClick={onClearEvents}
              title="Clear events"
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
          )}
          {isOpen && canExpand && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              title={expanded ? 'Compact dock height' : 'Expand dock height'}
              aria-label={expanded ? 'Compact dock height' : 'Expand dock height'}
              className="rounded-md p-1 text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530]"
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={isOpen}
            aria-label={isOpen ? 'Collapse bottom dock' : 'Expand bottom dock'}
            className="rounded-md p-1 text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {isOpen && activeTab === 'scope' && (
        <div className={dockHeightClass}>
          <ScopePanel
            bufferRef={scopeBufferRef}
            sampleRevision={scopeRevision}
            probeTargets={probeTargets}
            events={events}
            isRunning={isRunning}
            onClearScope={onClearScope}
          />
        </div>
      )}

      {isOpen && activeTab === 'logic' && (
        <div className={dockHeightClass}>
          <LogicAnalyzerPanel
            bufferRef={scopeBufferRef}
            sampleRevision={scopeRevision}
            probeTargets={probeTargets}
            events={events}
            onClearScope={onClearScope}
          />
        </div>
      )}

      {isOpen && activeTab === 'code' && (
        <div className={dockHeightClass}>
          <CodeEditorPanel
            mcuComponent={activeMcuComponent}
            mcuList={mcuComponents}
            snapshot={activeMcuSnapshot}
            isRunning={isRunning}
            onSelectMcu={onSelectMcu}
            onUpdateProgramProp={onUpdateMcuProgram}
            onUpdateClockProp={onUpdateMcuClock}
            onAssemble={onAssembleMcu}
            onStepInstruction={onStepMcuInstruction}
            onResetMcu={onResetMcu}
            onToggleRun={onToggleRun}
            onOpenReference={onOpenMcuReference}
          />
        </div>
      )}

      {isOpen && activeTab === 'registers' && (
        <div className={dockHeightClass}>
          <RegistersMemoryPanel
            mcuComponent={activeMcuComponent}
            mcuList={mcuComponents}
            snapshot={activeMcuSnapshot}
            onSelectMcu={onSelectMcu}
          />
        </div>
      )}

      {isOpen && activeTab === 'uart' && (
        <div className={dockHeightClass}>
          <UartConsolePanel
            mcuComponent={activeMcuComponent}
            mcuList={mcuComponents}
            snapshot={activeMcuSnapshot}
            onSelectMcu={onSelectMcu}
            onSendRx={onSendUartRx}
          />
        </div>
      )}

      {isOpen && activeTab === 'events' && (
        <div className="thin-scroll h-[140px] overflow-y-auto px-3 py-2">
          {events.length === 0 ? (
            <div className="flex h-full items-center text-[12px] text-[#6E6A85]">
              No simulation events yet. Overloads, failures, and circuit alerts appear here with timestamps.
            </div>
          ) : (
            <ul className="space-y-1">
              {events.map((evt) => {
                const badgeColor =
                  evt.severity === 'error'
                    ? 'text-[#E5484D]'
                    : evt.severity === 'warning'
                    ? 'text-[#B57B0A]'
                    : 'text-[#6C3BE8]';
                return (
                  <li key={evt.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (evt.componentId) onSelectComponent(evt.componentId);
                      }}
                      className={`flex w-full items-baseline gap-3 rounded-lg px-2 py-1 text-left text-[12px] transition-colors hover:bg-[#F6F5FB] ${
                        evt.componentId ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span className="shrink-0 font-mono-num text-[11px] text-[#6E6A85]">
                        t={evt.simTimeMs.toFixed(3)} ms
                      </span>
                      <span className={`shrink-0 font-mono-num text-[10px] font-semibold uppercase ${badgeColor}`}>
                        {evt.severity}
                      </span>
                      <span className="text-[#1B1530]">{evt.message}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
