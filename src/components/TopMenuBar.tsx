import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  StepForward,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { GUIDED_LESSONS } from '../lessons/lessonsCatalog';
import { PARTS_CATALOG } from '../solver/partsCatalog';
import { EXAMPLE_CIRCUITS } from '../solver/sampleCircuits';
import type { FailureModeSetting, PartType, SimSpeedSetting, SymbolStandard } from '../solver/types';

export interface TopMenuBarProps {
  projectName: string;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isRunning: boolean;
  simTimeMs: number;
  simSpeed: SimSpeedSetting;
  speedRatio: number;
  zoom: number;
  symbolStandard: SymbolStandard;
  failureMode: FailureModeSetting;
  overlays: {
    voltage: boolean;
    current: boolean;
    values: boolean;
    light: boolean;
    health: boolean;
  };
  eventsOpen: boolean;
  hasSelection: boolean;
  hasClipboard: boolean;
  hasFailedParts: boolean;
  hasMcu: boolean;
  activeLessonId: string | null;
  lessonPanelOpen: boolean;
  onNewProject: () => void;
  onOpenProject: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportJson: () => void;
  onExportSourceCode: () => void;
  onExportPdf: () => void;
  onExportZip: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onSelectAll: () => void;
  onDelete: () => void;
  onRotate: () => void;
  onFlipX: () => void;
  onFlipY: () => void;
  onToggleOverlay: (key: 'voltage' | 'current' | 'values' | 'light' | 'health') => void;
  onChangeSymbolStandard: (std: SymbolStandard) => void;
  onToggleEventsDock: () => void;
  onToggleRun: () => void;
  onStep: () => void;
  onResetSim: () => void;
  onResetFailures: () => void;
  onChangeFailureMode: (mode: FailureModeSetting) => void;
  onChangeSimSpeed: (speed: SimSpeedSetting) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onAddPartAtCenter: (type: PartType) => void;
  onStartLesson: (lessonId: string) => void;
  onToggleLessonPanel: () => void;
  onLoadExample: (exampleId: string) => void;
  onRunSelfTest: () => void;
  onOpenShortcuts: () => void;
}

type MenuKey = 'File' | 'Edit' | 'View' | 'Simulate' | 'Parts' | 'Learn' | 'Examples' | 'Help';

interface MenuItemDef {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  dividerBefore?: boolean;
  onClick: () => void;
}

export const TopMenuBar: React.FC<TopMenuBarProps> = (props) => {
  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Partial<Record<MenuKey, HTMLButtonElement | null>>>({});
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const menuOrder: MenuKey[] = ['File', 'Edit', 'View', 'Simulate', 'Parts', 'Learn', 'Examples', 'Help'];

  useEffect(() => {
    const handleDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openMenu) {
        const prev = openMenu;
        setOpenMenu(null);
        triggerRefs.current[prev]?.focus();
      }
    };
    window.addEventListener('mousedown', handleDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const menus: Record<MenuKey, MenuItemDef[]> = {
    File: [
      { label: 'New Circuit', shortcut: 'Ctrl+N', onClick: props.onNewProject },
      { label: 'Open Project (.json)...', shortcut: 'Ctrl+O', onClick: props.onOpenProject },
      {
        label: 'Save Project (.json)',
        shortcut: 'Ctrl+S',
        dividerBefore: true,
        onClick: props.onExportJson,
      },
      { label: 'Export Schematic PNG (2x)...', onClick: props.onExportPng },
      { label: 'Export Schematic SVG...', onClick: props.onExportSvg },
      {
        label: 'Export MCU Source Code (.s / .asm)',
        disabled: !props.hasMcu,
        onClick: props.onExportSourceCode,
      },
      {
        label: 'Export Full PDF Report...',
        dividerBefore: true,
        onClick: props.onExportPdf,
      },
      { label: 'Export All Bundle (.zip)...', onClick: props.onExportZip },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !props.canUndo, onClick: props.onUndo },
      { label: 'Redo', shortcut: 'Ctrl+Y', disabled: !props.canRedo, onClick: props.onRedo },
      { label: 'Cut', shortcut: 'Ctrl+X', disabled: !props.hasSelection, dividerBefore: true, onClick: props.onCut },
      { label: 'Copy', shortcut: 'Ctrl+C', disabled: !props.hasSelection, onClick: props.onCopy },
      { label: 'Paste', shortcut: 'Ctrl+V', disabled: !props.hasClipboard, onClick: props.onPaste },
      { label: 'Select All', shortcut: 'Ctrl+A', onClick: props.onSelectAll },
      { label: 'Delete Selected', shortcut: 'Del', disabled: !props.hasSelection, onClick: props.onDelete },
      { label: 'Rotate 90°', shortcut: 'R', disabled: !props.hasSelection, dividerBefore: true, onClick: props.onRotate },
      { label: 'Flip Horizontal', shortcut: 'X', disabled: !props.hasSelection, onClick: props.onFlipX },
      { label: 'Flip Vertical', shortcut: 'Y', disabled: !props.hasSelection, onClick: props.onFlipY },
    ],
    View: [
      { label: 'Overlay: Voltage', checked: props.overlays.voltage, onClick: () => props.onToggleOverlay('voltage') },
      { label: 'Overlay: Current Flow', checked: props.overlays.current, onClick: () => props.onToggleOverlay('current') },
      { label: 'Overlay: Part Values', checked: props.overlays.values, onClick: () => props.onToggleOverlay('values') },
      { label: 'Overlay: LED Light', checked: props.overlays.light, onClick: () => props.onToggleOverlay('light') },
      { label: 'Overlay: Health Badges', checked: props.overlays.health, onClick: () => props.onToggleOverlay('health') },
      {
        label: 'Symbols: ANSI (Zigzag)',
        checked: props.symbolStandard === 'ansi',
        dividerBefore: true,
        onClick: () => props.onChangeSymbolStandard('ansi'),
      },
      {
        label: 'Symbols: IEC (Box)',
        checked: props.symbolStandard === 'iec',
        onClick: () => props.onChangeSymbolStandard('iec'),
      },
      { label: 'Zoom In', shortcut: '+', dividerBefore: true, onClick: props.onZoomIn },
      { label: 'Zoom Out', shortcut: '-', onClick: props.onZoomOut },
      { label: 'Fit Schematic', shortcut: 'F', onClick: props.onZoomFit },
      { label: 'View Bottom Dock (Scope / Logic / Code / Events)', checked: props.eventsOpen, dividerBefore: true, onClick: props.onToggleEventsDock },
    ],
    Simulate: [
      { label: props.isRunning ? 'Pause Simulation' : 'Run Simulation', shortcut: 'F5', onClick: props.onToggleRun },
      { label: 'Step Transient (1 ms)', shortcut: 'F10', onClick: props.onStep },
      { label: 'Reset Simulation & Failures', shortcut: 'F6', onClick: props.onResetSim },
      { label: 'Replace All Failed Parts', disabled: !props.hasFailedParts, onClick: props.onResetFailures },
      {
        label: 'Failure Mode: Realistic',
        checked: props.failureMode === 'realistic',
        dividerBefore: true,
        onClick: () => props.onChangeFailureMode('realistic'),
      },
      {
        label: 'Failure Mode: Warn Only',
        checked: props.failureMode === 'warn_only',
        onClick: () => props.onChangeFailureMode('warn_only'),
      },
      {
        label: 'Failure Mode: Off',
        checked: props.failureMode === 'off',
        onClick: () => props.onChangeFailureMode('off'),
      },
    ],
    Parts: PARTS_CATALOG.map((p) => ({
      label: `Place ${p.name}`,
      onClick: () => props.onAddPartAtCenter(p.type),
    })),
    Learn: [
      ...GUIDED_LESSONS.map((lesson) => ({
        label: `${lesson.number}. ${lesson.title}`,
        checked: props.activeLessonId === lesson.id,
        onClick: () => props.onStartLesson(lesson.id),
      })),
      {
        label: props.lessonPanelOpen ? 'Hide Lesson Guide Drawer' : 'Show Lesson Guide Drawer',
        checked: props.lessonPanelOpen,
        disabled: !props.activeLessonId,
        dividerBefore: true,
        onClick: props.onToggleLessonPanel,
      },
    ],
    Examples: EXAMPLE_CIRCUITS.map((ex) => ({
      label: ex.name,
      onClick: () => props.onLoadExample(ex.id),
    })),
    Help: [
      { label: 'Run Self-Test...', onClick: props.onRunSelfTest },
      { label: 'Keyboard Shortcuts & Ratings', shortcut: '?', onClick: props.onOpenShortcuts },
    ],
  };

  const handleMenuTriggerKeyDown = (key: MenuKey, e: React.KeyboardEvent<HTMLButtonElement>) => {
    const idx = menuOrder.indexOf(key);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = menuOrder[(idx + 1) % menuOrder.length];
      triggerRefs.current[next]?.focus();
      if (openMenu) setOpenMenu(next);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = menuOrder[(idx - 1 + menuOrder.length) % menuOrder.length];
      triggerRefs.current[prev]?.focus();
      if (openMenu) setOpenMenu(prev);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpenMenu(key);
      requestAnimationFrame(() => {
        const first = menuContainerRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
        first?.focus();
      });
    }
  };

  const handleMenuDropdownKeyDown = (key: MenuKey, e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = menuOrder.indexOf(key);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = menuOrder[(idx + 1) % menuOrder.length];
      setOpenMenu(next);
      triggerRefs.current[next]?.focus();
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = menuOrder[(idx - 1 + menuOrder.length) % menuOrder.length];
      setOpenMenu(prev);
      triggerRefs.current[prev]?.focus();
      return;
    }
    const items = Array.from(
      menuContainerRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []
    );
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIdx + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  };

  return (
    <header
      ref={barRef}
      className="panel-surface flex h-11 shrink-0 items-center justify-between gap-2 rounded-full px-3"
    >
      {/* Left: Brand wordmark + Menus */}
      <div className="flex min-w-0 items-center gap-1">
        <span className="mr-1.5 pl-1.5 text-[13px] font-semibold tracking-tight text-[#1B1530] whitespace-nowrap shrink-0">
          VoltBench
        </span>
        <span className="mr-1.5 h-4 w-px shrink-0 bg-[#E4E0F0]" aria-hidden="true" />

        <nav className="flex items-center gap-0.5" aria-label="Main menu">
          {menuOrder.map((key) => {
            const isOpen = openMenu === key;
            return (
              <div key={key} className="relative">
                <button
                  ref={(el) => {
                    triggerRefs.current[key] = el;
                  }}
                  type="button"
                  onClick={() => setOpenMenu(isOpen ? null : key)}
                  onMouseEnter={() => {
                    if (openMenu && openMenu !== key) setOpenMenu(key);
                  }}
                  onKeyDown={(e) => handleMenuTriggerKeyDown(key, e)}
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  className={`rounded-full px-2 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#6C3BE8] ${
                    isOpen
                      ? 'bg-[#EFEAFD] text-[#6C3BE8]'
                      : 'text-[#1B1530] hover:bg-[#F6F5FB]'
                  }`}
                >
                  {key}
                </button>
                {isOpen && (
                  <div
                    ref={menuContainerRef}
                    role="menu"
                    aria-label={`${key} menu`}
                    onKeyDown={(e) => handleMenuDropdownKeyDown(key, e)}
                    className="panel-surface thin-scroll absolute left-0 top-9 z-50 max-h-[70vh] min-w-[260px] overflow-y-auto rounded-xl p-1.5"
                  >
                    {menus[key].map((item, idx) => (
                      <React.Fragment key={`${item.label}-${idx}`}>
                        {item.dividerBefore && <div className="my-1 h-px bg-[#E4E0F0]" />}
                        <button
                          type="button"
                          role="menuitem"
                          disabled={item.disabled}
                          onClick={() => {
                            if (item.disabled) return;
                            item.onClick();
                            setOpenMenu(null);
                          }}
                          className="flex w-full items-center justify-between gap-4 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-[#1B1530] transition-colors hover:bg-[#EFEAFD] hover:text-[#6C3BE8] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
                        >
                          <span className="flex items-center gap-2 whitespace-nowrap">
                            <span className="inline-block w-3 text-center font-mono-num text-[11px] text-[#6C3BE8]">
                              {item.checked ? '✓' : ''}
                            </span>
                            <span>{item.label}</span>
                          </span>
                          {item.shortcut && (
                            <span className="font-mono-num text-[11px] text-[#6E6A85]">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <span className="ml-1.5 hidden truncate max-w-[180px] text-[12px] text-[#6E6A85] xl:inline">
          · {props.projectName}
          {props.isDirty ? ' *' : ''}
        </span>
      </div>

      {/* Right: Icon pill groups */}
      <div className="flex shrink-0 items-center gap-2">
        {/* Undo / Redo */}
        <div className="flex items-center rounded-full border border-[#E4E0F0] bg-[#F6F5FB] p-0.5">
          <button
            type="button"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            disabled={!props.canUndo}
            onClick={props.onUndo}
            className="rounded-full p-1.5 text-[#1B1530] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            disabled={!props.canRedo}
            onClick={props.onRedo}
            className="rounded-full p-1.5 text-[#1B1530] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Run / Pause / Step / Reset */}
        <div className="flex items-center gap-0.5 rounded-full border border-[#E4E0F0] bg-[#F6F5FB] p-0.5">
          <button
            type="button"
            onClick={props.onToggleRun}
            title={props.isRunning ? 'Pause (F5)' : 'Run (F5)'}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#6C3BE8] ${
              props.isRunning
                ? 'bg-[#6C3BE8] text-white hover:bg-[#5B2DD0]'
                : 'bg-[#6C3BE8] text-white hover:bg-[#5B2DD0]'
            }`}
          >
            {props.isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{props.isRunning ? 'Pause' : 'Run'}</span>
          </button>
          <button
            type="button"
            onClick={props.onStep}
            title="Step 1 ms (F10)"
            aria-label="Step simulation"
            className="rounded-full p-1.5 text-[#1B1530] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <StepForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={props.onResetSim}
            title="Reset simulation & failures (F6)"
            aria-label="Reset simulation"
            className="rounded-full p-1.5 text-[#1B1530] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <select
            aria-label="Simulation speed"
            value={props.simSpeed}
            onChange={(e) => {
              const raw = e.target.value;
              props.onChangeSimSpeed(raw === 'max' ? 'max' : (Number(raw) as SimSpeedSetting));
            }}
            className="rounded-full border border-[#E4E0F0] bg-white px-2 py-0.5 font-mono-num text-[11px] font-medium text-[#1B1530] focus:outline-none"
          >
            <option value={0.25}>0.25×</option>
            <option value={1}>1×</option>
            <option value={4}>4×</option>
            <option value="max">Max</option>
          </select>
          <span
            className="px-2 font-mono-num text-[11px] text-[#6E6A85] whitespace-nowrap"
            title="Simulated time and achieved sim/real speed ratio"
          >
            t={(props.simTimeMs / 1000).toFixed(3)}s · {props.speedRatio.toFixed(2)}×rt
          </span>
        </div>

        {/* Zoom / Fit */}
        <div className="flex items-center rounded-full border border-[#E4E0F0] bg-[#F6F5FB] p-0.5">
          <button
            type="button"
            onClick={props.onZoomOut}
            title="Zoom Out (-)"
            aria-label="Zoom out"
            className="rounded-full p-1.5 text-[#1B1530] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[42px] text-center font-mono-num text-[11px] text-[#1B1530]">
            {Math.round(props.zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={props.onZoomIn}
            title="Zoom In (+)"
            aria-label="Zoom in"
            className="rounded-full p-1.5 text-[#1B1530] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={props.onZoomFit}
            title="Fit Schematic (F)"
            aria-label="Fit schematic"
            className="rounded-full p-1.5 text-[#1B1530] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
