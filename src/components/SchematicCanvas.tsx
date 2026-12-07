import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPinWorldPos } from '../solver/dcSolver';
import { PARTS_BY_TYPE, SCOPE_CHANNEL_COLORS } from '../solver/partsCatalog';
import type {
  CircuitSchematic,
  ComponentInstance,
  PartTelemetry,
  PartType,
  ScopeChannelId,
  SolverResult,
  SymbolStandard,
  WireEndpoint,
  WireInstance,
  WirePoint,
} from '../solver/types';
import { formatSI, formatSIMeter } from '../solver/units';
import {
  computeJunctionDots,
  createComponentInstance,
  createUid,
  pointHitsWire,
  routeOrthogonal,
  simplifyOrthogonalPoints,
  snapPoint,
  snapToGrid,
  syncWiresToMovedComponents,
} from '../state/projectModel';
import { PartSymbol } from './PartSymbol';

export interface CanvasOverlays {
  voltage: boolean;
  current: boolean;
  values: boolean;
  light: boolean;
  health: boolean;
}

interface SchematicCanvasProps {
  schematic: CircuitSchematic;
  solverResult: SolverResult | null;
  selectedCompIds: string[];
  selectedWireIds: string[];
  symbolStandard: SymbolStandard;
  overlays: CanvasOverlays;
  isRunning: boolean;
  recentlyFailedIds: Set<string>;
  zoom: number;
  pan: { x: number; y: number };
  svgRef: React.RefObject<SVGSVGElement | null>;
  onChangeZoom: (nextZoom: number) => void;
  onChangePan: (nextPan: { x: number; y: number }) => void;
  onSelect: (compIds: string[], wireIds: string[]) => void;
  onCommitSchematic: (next: CircuitSchematic, recordHistory?: boolean) => void;
  onToggleOverlay: (key: keyof CanvasOverlays) => void;
  onTransientPropChange: (compId: string, key: string, value: number | boolean | string) => void;
  onSetWireProbe?: (wireId: string, channel?: ScopeChannelId) => void;
}

// Accessible 8-color signal palette for voltage/probe visualization
const SIGNAL_COLORS = [
  '#1B1530', // 0V Ground
  '#0284C7', // Low positive (0..1.5V)
  '#1FA971', // ~1.5..3.3V
  '#6C3BE8', // ~3.3..5.5V
  '#D97706', // ~5.5..12V
  '#E5484D', // > 12V high voltage
  '#0D9488', // Negative low
  '#9333EA', // Negative high
];

function getVoltageColor(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return '#6E6A85';
  if (Math.abs(v) < 0.05) return SIGNAL_COLORS[0];
  if (v > 0) {
    if (v <= 1.5) return SIGNAL_COLORS[1];
    if (v <= 3.6) return SIGNAL_COLORS[2];
    if (v <= 6.0) return SIGNAL_COLORS[3];
    if (v <= 15.0) return SIGNAL_COLORS[4];
    return SIGNAL_COLORS[5];
  }
  return v >= -5 ? SIGNAL_COLORS[6] : SIGNAL_COLORS[7];
}

function getPinOutwardCurrent(
  comp: ComponentInstance,
  pinId: string,
  tel: PartTelemetry | undefined
): number {
  if (!tel) return 0;
  const i = tel.currentThrough;
  switch (comp.type) {
    case 'battery':
    case 'bench_supply':
    case 'function_gen':
      return pinId === 'pos' ? i : -i;
    case 'led':
    case 'signal_diode':
    case 'rectifier_diode':
    case 'zener_diode':
      return pinId === 'anode' ? -i : i;
    case 'resistor':
    case 'capacitor':
    case 'inductor':
    case 'spst_switch':
    case 'push_button':
    case 'fuse':
      return pinId === 'a' ? -i : i;
    case 'voltmeter':
    case 'ammeter':
    case 'dc_motor':
    case 'buzzer':
      return pinId === 'pos' ? -i : i;
    case 'npn_bjt':
      if (pinId === 'collector') return -i;
      if (pinId === 'emitter') return i;
      return 0;
    case 'pnp_bjt':
      if (pinId === 'emitter') return i;
      if (pinId === 'collector') return -i;
      return 0;
    case 'n_mosfet':
      if (pinId === 'drain') return -i;
      if (pinId === 'source') return i;
      return 0;
    case 'p_mosfet':
      if (pinId === 'source') return i;
      if (pinId === 'drain') return -i;
      return 0;
    case 'relay':
      if (pinId === 'coil_a') return -i;
      if (pinId === 'coil_b') return i;
      return 0;
    case 'op_amp':
    case 'logic_gate':
      return pinId === 'out' ? i : 0;
    case 'potentiometer':
      if (pinId === 'a') return -i;
      if (pinId === 'b') return i;
      return 0;
    case 'rv32i_mcu':
    case 'mcs51_mcu':
      return tel.pinCurrents?.[pinId] ?? 0;
    default:
      return 0;
  }
}

function getWireFlow(
  wire: WireInstance,
  compMap: Map<string, ComponentInstance>,
  result: SolverResult | null
): number {
  if (!result || !result.ok) return 0;
  if (wire.from) {
    const c = compMap.get(wire.from.componentId);
    if (c) {
      const flow = getPinOutwardCurrent(c, wire.from.pinId, result.telemetry[c.id]);
      if (Math.abs(flow) > 1e-9) return flow;
    }
  }
  if (wire.to) {
    const c = compMap.get(wire.to.componentId);
    if (c) {
      const flowIntoEnd = getPinOutwardCurrent(c, wire.to.pinId, result.telemetry[c.id]);
      // Outward from `to` pin means flowing from `to` -> `from`, so negate for `from` -> `to`
      if (Math.abs(flowIntoEnd) > 1e-9) return -flowIntoEnd;
    }
  }
  return 0;
}

interface PrecomputedWireGeom {
  wire: WireInstance;
  ptsStr: string;
  segs: { x1: number; y1: number; x2: number; y2: number; len: number }[];
  totalLen: number;
  midPt: WirePoint;
  fallbackPinKey?: string;
}

function getWireVoltageFast(
  geom: PrecomputedWireGeom,
  result: SolverResult | null
): number | undefined {
  if (!result || !result.ok) return undefined;
  const { wire, fallbackPinKey } = geom;
  if (wire.from) {
    const v = result.pinVoltages[`${wire.from.componentId}.${wire.from.pinId}`];
    if (v !== undefined) return v;
  }
  if (wire.to) {
    const v = result.pinVoltages[`${wire.to.componentId}.${wire.to.pinId}`];
    if (v !== undefined) return v;
  }
  if (fallbackPinKey) {
    return result.pinVoltages[fallbackPinKey];
  }
  return undefined;
}

interface ComponentsLayerProps {
  components: ComponentInstance[];
  solverResult: SolverResult | null;
  selectedCompIds: string[];
  symbolStandard: SymbolStandard;
  overlays: CanvasOverlays;
  recentlyFailedIds: Set<string>;
  hoveredPin: {
    componentId: string;
    pinId: string;
    ref: string;
    pinName: string;
    x: number;
    y: number;
  } | null;
  onPartPointerDown: (e: React.PointerEvent, comp: ComponentInstance) => void;
  onPinPointerDown: (
    e: React.PointerEvent,
    comp: ComponentInstance,
    pinId: string,
    worldPos: WirePoint
  ) => void;
  onHoverPin: (
    pin: {
      componentId: string;
      pinId: string;
      ref: string;
      pinName: string;
      x: number;
      y: number;
    } | null
  ) => void;
  onTransientPropChange: (compId: string, key: string, value: number | boolean | string) => void;
}

const SchematicComponentsLayer: React.FC<ComponentsLayerProps> = React.memo(
  ({
    components,
    solverResult,
    selectedCompIds,
    symbolStandard,
    overlays,
    recentlyFailedIds,
    hoveredPin,
    onPartPointerDown,
    onPinPointerDown,
    onHoverPin,
    onTransientPropChange,
  }) => {
    const selectedSet = useMemo(() => new Set(selectedCompIds), [selectedCompIds]);
    return (
      <>
        {components.map((comp) => {
          const def = PARTS_BY_TYPE[comp.type];
          const isSelected = selectedSet.has(comp.id);
          const tel = solverResult?.telemetry[comp.id];
          const valLabel = formatPartPrimaryValue(comp);

          const maxPct = tel ? Math.max(tel.currentPct, tel.voltagePct, tel.powerPct) : 0;
          let healthColor = '#1FA971';
          let healthBadgeText = 'OK';
          if (comp.failed || tel?.operatingState === 'FAILED') {
            healthColor = '#E5484D';
            healthBadgeText = 'FAIL';
          } else if (tel?.operatingState === 'OVERLOADED' || maxPct > 100) {
            healthColor = '#E5484D';
            healthBadgeText = 'OVL';
          } else if (tel?.operatingState === 'UNDERDRIVEN') {
            healthColor = '#E8A317';
            healthBadgeText = 'LOW';
          } else if (maxPct > 70) {
            healthColor = '#E8A317';
            healthBadgeText = `${Math.round(maxPct)}%`;
          }

          const transformStr = `translate(${comp.x}, ${comp.y}) rotate(${comp.rotation}) scale(${comp.flipX ? -1 : 1}, ${comp.flipY ? -1 : 1})`;

          const isMcuPart = comp.type === 'rv32i_mcu' || comp.type === 'mcs51_mcu';
          const isTallPart =
            comp.type === 'npn_bjt' ||
            comp.type === 'pnp_bjt' ||
            comp.type === 'n_mosfet' ||
            comp.type === 'p_mosfet' ||
            comp.type === 'op_amp' ||
            comp.type === 'relay';
          const refY =
            comp.type === 'ground' ? 24 : isMcuPart ? -92 : isTallPart ? -38 : -28;
          const valY =
            comp.type === 'battery' ? 42 : isMcuPart ? 95 : isTallPart ? 40 : 28;
          const liveY = valY + 11;
          const regionText = tel?.region;
          const regionColor =
            regionText === 'SATURATION'
              ? '#1FA971'
              : regionText === 'ACTIVE'
              ? '#6C3BE8'
              : '#6E6A85';
          const regionW = regionText === 'SATURATION' ? 58 : 42;

          return (
            <g key={comp.id}>
              <g
                transform={transformStr}
                onPointerDown={(e) => onPartPointerDown(e, comp)}
                className={
                  comp.type === 'spst_switch' || comp.type === 'push_button'
                    ? 'cursor-pointer'
                    : 'cursor-move'
                }
              >
                {isSelected && (
                  <rect
                    x={def.bounds.x - 5}
                    y={def.bounds.y - 5}
                    width={def.bounds.w + 10}
                    height={def.bounds.h + 10}
                    rx={8}
                    fill="#EFEAFD"
                    fillOpacity={0.35}
                    stroke="#6C3BE8"
                    strokeWidth={1.2}
                    strokeDasharray="3 2"
                    data-no-export="true"
                  />
                )}
                <rect
                  x={def.bounds.x}
                  y={def.bounds.y}
                  width={def.bounds.w}
                  height={def.bounds.h}
                  fill="transparent"
                  data-no-export="true"
                />
                <PartSymbol
                  type={comp.type}
                  props={comp.props}
                  standard={symbolStandard}
                  failed={comp.failed}
                  justFailed={recentlyFailedIds.has(comp.id)}
                  selected={isSelected}
                  telemetry={tel}
                  showLight={overlays.light}
                />
              </g>

              <g transform={`translate(${comp.x}, ${comp.y})`} pointerEvents="none">
                <text
                  x={0}
                  y={refY}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={600}
                  fill={comp.failed ? '#E5484D' : '#1B1530'}
                >
                  {comp.ref}
                </text>
                {overlays.values && valLabel && (
                  <text
                    x={0}
                    y={valY}
                    textAnchor="middle"
                    fontSize={9.5}
                    className="font-mono-num"
                    fill="#6E6A85"
                  >
                    {valLabel}
                  </text>
                )}
                {overlays.values &&
                  solverResult?.ok &&
                  tel &&
                  comp.type !== 'ground' &&
                  comp.type !== 'voltmeter' &&
                  comp.type !== 'ammeter' &&
                  comp.type !== 'scope_probe' && (
                    <text
                      x={0}
                      y={liveY}
                      textAnchor="middle"
                      fontSize={9}
                      className="font-mono-num"
                      fill="#6C3BE8"
                    >
                      {comp.type === 'dc_motor'
                        ? `${Math.round(tel.motorRpm ?? 0)} RPM · ${formatSIMeter(Math.abs(tel.currentThrough), 'A')}`
                        : comp.type === 'logic_gate'
                        ? `${tel.logicLevel ?? 'LOW'} (${tel.voltageAcross.toFixed(2)} V)`
                        : `${formatSIMeter(tel.voltageAcross, 'V')} · ${formatSIMeter(Math.abs(tel.currentThrough), 'A')}`}
                    </text>
                  )}

                {solverResult?.ok && regionText && !comp.failed && (
                  <g transform={`translate(-34, ${refY + 11})`}>
                    <rect
                      x={-regionW / 2}
                      y={-6}
                      width={regionW}
                      height={12}
                      rx={3}
                      fill="#FFFFFF"
                      stroke={regionColor}
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize={6.8}
                      fontWeight={700}
                      className="font-mono-num"
                      fill={regionColor}
                    >
                      {regionText}
                    </text>
                  </g>
                )}

                {overlays.health && comp.type !== 'ground' && (
                  <g transform={`translate(${isMcuPart ? 36 : 28}, ${isMcuPart ? -90 : isTallPart ? -36 : -26})`}>
                    <rect
                      x={-13}
                      y={-7}
                      width={26}
                      height={13}
                      rx={4}
                      fill="#FFFFFF"
                      stroke={healthColor}
                      strokeWidth={1.1}
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize={7.5}
                      fontWeight={700}
                      className="font-mono-num"
                      fill={healthColor}
                    >
                      {healthBadgeText}
                    </text>
                  </g>
                )}
              </g>

              {isSelected && comp.type === 'potentiometer' && (
                <g
                  transform={`translate(${comp.x}, ${comp.y + 48})`}
                  data-no-export="true"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <rect x={-34} y={-10} width={68} height={20} rx={6} fill="#FFFFFF" stroke="#E4E0F0" />
                  <foreignObject x={-30} y={-8} width={60} height={16}>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Number(comp.props.wiper ?? 50)}
                      onChange={(e) =>
                        onTransientPropChange(comp.id, 'wiper', Number(e.target.value))
                      }
                      aria-label={`${comp.ref} wiper`}
                      className="h-3 w-full accent-[#6C3BE8] cursor-pointer"
                    />
                  </foreignObject>
                </g>
              )}

              {def.pins.map((pin) => {
                const wp = getPinWorldPos(comp, pin);
                const pinKey = `${comp.id}.${pin.id}`;
                const isHovered =
                  hoveredPin?.componentId === comp.id && hoveredPin?.pinId === pin.id;
                return (
                  <g key={pinKey}>
                    <circle
                      cx={wp.x}
                      cy={wp.y}
                      r={isHovered ? 4.8 : 2.6}
                      fill={isHovered ? '#6C3BE8' : '#FFFFFF'}
                      stroke="#6C3BE8"
                      strokeWidth={1.3}
                      data-no-export="true"
                    />
                    <circle
                      cx={wp.x}
                      cy={wp.y}
                      r={9}
                      fill="transparent"
                      className="cursor-crosshair"
                      data-no-export="true"
                      onPointerEnter={() =>
                        onHoverPin({
                          componentId: comp.id,
                          pinId: pin.id,
                          ref: comp.ref,
                          pinName: pin.name,
                          x: wp.x,
                          y: wp.y,
                        })
                      }
                      onPointerLeave={() => onHoverPin(null)}
                      onPointerDown={(e) => onPinPointerDown(e, comp, pin.id, wp)}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </>
    );
  }
);

function formatPartPrimaryValue(comp: ComponentInstance): string {
  switch (comp.type) {
    case 'resistor':
      return formatSI(Number(comp.props.resistance ?? 1000), 'Ω');
    case 'potentiometer':
      return `${formatSI(Number(comp.props.resistance ?? 10000), 'Ω')} (${Math.round(Number(comp.props.wiper ?? 50))}%)`;
    case 'battery':
      return formatSI(Number(comp.props.voltage ?? 5), 'V');
    case 'bench_supply':
      return `${Number(comp.props.voltage ?? 5).toFixed(1)}V / ${formatSI(Number(comp.props.currentLimit ?? 0.5), 'A')}`;
    case 'function_gen':
      return `${String(comp.props.waveform ?? 'sine').toUpperCase()} ${formatSI(Number(comp.props.frequency ?? 1000), 'Hz')}`;
    case 'capacitor':
      return formatSI(Number(comp.props.capacitance ?? 1e-6), 'F');
    case 'inductor':
      return formatSI(Number(comp.props.inductance ?? 10e-3), 'H');
    case 'fuse':
      return formatSI(Number(comp.props.currentRating ?? 0.5), 'A');
    case 'led':
      return String(comp.props.color ?? 'red').toUpperCase();
    case 'scope_probe':
      return `CH${comp.props.channel ?? '1'}`;
    case 'spst_switch':
    case 'push_button':
      return comp.props.closed ? 'CLOSED' : 'OPEN';
    case 'signal_diode':
      return '1N4148';
    case 'rectifier_diode':
      return '1N4007';
    case 'zener_diode':
      return `Vz=${formatSI(Number(comp.props.zenerVoltage ?? 5.1), 'V')}`;
    case 'npn_bjt':
    case 'pnp_bjt':
      return `β=${Math.round(Number(comp.props.beta ?? 100))}`;
    case 'n_mosfet':
    case 'p_mosfet':
      return `Vth=${Number(comp.props.vth ?? 2).toFixed(1)}V`;
    case 'op_amp':
      return `Aol=${formatSI(Number(comp.props.gain ?? 100000), '')}`;
    case 'logic_gate':
      return `${String(comp.props.gateType ?? 'AND')} (${comp.props.logicFamily === 'cmos_3v3' ? '3.3V' : '5V'})`;
    case 'dc_motor':
      return `${formatSI(Number(comp.props.nominalVoltage ?? 6), 'V')} DC`;
    case 'relay':
      return `Pull ${Number(comp.props.pullInVoltage ?? 3.5).toFixed(1)}V`;
    case 'buzzer':
      return formatSI(Number(comp.props.frequency ?? 2400), 'Hz');
    case 'rv32i_mcu':
      return `RV32I · ${formatSI(Number(comp.props.clockHz ?? 10000), 'Hz')}`;
    case 'mcs51_mcu':
      return `8051 · ${formatSI(Number(comp.props.clockHz ?? 10000), 'Hz')}`;
    default:
      return '';
  }
}

export const SchematicCanvas: React.FC<SchematicCanvasProps> = ({
  schematic,
  solverResult,
  selectedCompIds,
  selectedWireIds,
  symbolStandard,
  overlays,
  isRunning,
  recentlyFailedIds,
  zoom,
  pan,
  svgRef,
  onChangeZoom,
  onChangePan,
  onSelect,
  onCommitSchematic,
  onToggleOverlay,
  onTransientPropChange,
  onSetWireProbe,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  // Interaction modes
  const [panDrag, setPanDrag] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [compDrag, setCompDrag] = useState<{
    compId: string;
    startWorldX: number;
    startWorldY: number;
    origPositions: Map<string, { x: number; y: number }>;
    moved: boolean;
  } | null>(null);

  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [wiring, setWiring] = useState<{
    startPoint: WirePoint;
    from?: WireEndpoint;
    cursorPoint: WirePoint;
    horizontalFirst: boolean;
  } | null>(null);

  const [hoveredPin, setHoveredPin] = useState<{
    componentId: string;
    pinId: string;
    ref: string;
    pinName: string;
    x: number;
    y: number;
  } | null>(null);

  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [pressedButtonId, setPressedButtonId] = useState<string | null>(null);
  const [flowPhase, setFlowPhase] = useState(0);

  const compMap = useMemo(
    () => new Map(schematic.components.map((c) => [c.id, c])),
    [schematic.components]
  );

  const junctions = useMemo(
    () => computeJunctionDots(schematic.wires, schematic.components),
    [schematic.wires, schematic.components]
  );

  // Precompute wire polyline strings, segments, midpoints, and fallback pin key once per topology edit
  const wireGeoms = useMemo<PrecomputedWireGeom[]>(() => {
    const pinPositions: { key: string; pos: WirePoint }[] = [];
    for (const c of schematic.components) {
      const def = PARTS_BY_TYPE[c.type];
      for (const p of def.pins) {
        pinPositions.push({ key: `${c.id}.${p.id}`, pos: getPinWorldPos(c, p) });
      }
    }

    return schematic.wires.map((wire) => {
      const ptsStr = wire.points.map((p) => `${p.x},${p.y}`).join(' ');
      const segs: { x1: number; y1: number; x2: number; y2: number; len: number }[] = [];
      let totalLen = 0;
      for (let i = 0; i < wire.points.length - 1; i++) {
        const a = wire.points[i];
        const b = wire.points[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len > 0) {
          segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, len });
          totalLen += len;
        }
      }
      let midPt = wire.points[0] ?? { x: 0, y: 0 };
      if (segs.length > 0) {
        let rem = totalLen * 0.5;
        for (const s of segs) {
          if (rem <= s.len) {
            const t = rem / s.len;
            midPt = { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t };
            break;
          }
          rem -= s.len;
        }
      }
      let fallbackPinKey: string | undefined;
      if (!wire.from && !wire.to) {
        for (const pp of pinPositions) {
          if (pointHitsWire(pp.pos, wire, 2)) {
            fallbackPinKey = pp.key;
            break;
          }
        }
      }
      return { wire, ptsStr, segs, totalLen, midPt, fallbackPinKey };
    });
  }, [schematic.wires, schematic.components]);

  // Throttled ~30fps current-flow phase animation (skipped when reduced-motion enabled)
  useEffect(() => {
    if (!overlays.current || !isRunning || !solverResult?.ok) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    let rafId = 0;
    let last = performance.now();
    let lastCommit = last;
    const tick = (now: number) => {
      if (now - lastCommit >= 32) {
        const dt = Math.min(0.08, (now - last) / 1000);
        last = now;
        lastCommit = now;
        setFlowPhase((p) => (p + dt) % 1000);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [overlays.current, isRunning, solverResult?.ok]);

  // Keyboard handlers for Space-pan, Esc-cancel-wiring, Tab-flip-elbow
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key === 'Escape' && wiring) {
        setWiring(null);
      } else if (e.key === 'Tab' && wiring) {
        e.preventDefault();
        setWiring((prev) => (prev ? { ...prev, horizontalFirst: !prev.horizontalFirst } : null));
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [wiring]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): WirePoint => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom, svgRef]
  );

  // Snap cursor to nearest pin if within 12 world px, otherwise 10px grid
  const findNearestPin = useCallback(
    (worldPt: WirePoint, excludeKey?: string) => {
      let best: { componentId: string; pinId: string; pos: WirePoint; dist: number } | null = null;
      for (const comp of schematic.components) {
        const def = PARTS_BY_TYPE[comp.type];
        for (const pin of def.pins) {
          if (excludeKey === `${comp.id}.${pin.id}`) continue;
          const pos = getPinWorldPos(comp, pin);
          const d = Math.hypot(worldPt.x - pos.x, worldPt.y - pos.y);
          if (d <= 12 && (!best || d < best.dist)) {
            best = { componentId: comp.id, pinId: pin.id, pos, dist: d };
          }
        }
      }
      return best;
    },
    [schematic.components]
  );

  const finishWiringAt = useCallback(
    (endWorld: WirePoint, toPin?: WireEndpoint) => {
      if (!wiring) return;
      const targetPt = snapPoint(endWorld);
      if (targetPt.x === wiring.startPoint.x && targetPt.y === wiring.startPoint.y) {
        setWiring(null);
        return;
      }
      if (
        wiring.from &&
        toPin &&
        wiring.from.componentId === toPin.componentId &&
        wiring.from.pinId === toPin.pinId
      ) {
        setWiring(null);
        return;
      }
      const pts = simplifyOrthogonalPoints(
        routeOrthogonal(wiring.startPoint, targetPt, wiring.horizontalFirst)
      );
      if (pts.length >= 2) {
        const newWire: WireInstance = {
          id: createUid('w'),
          points: pts,
          from: wiring.from,
          to: toPin,
        };
        onCommitSchematic(
          {
            ...schematic,
            wires: [...schematic.wires, newWire],
          },
          true
        );
      }
      setWiring(null);
    },
    [wiring, schematic, onCommitSchematic]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.min(3.0, Math.max(0.35, zoom * factor));
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const worldX = (mouseX - pan.x) / zoom;
    const worldY = (mouseY - pan.y) / zoom;
    onChangeZoom(nextZoom);
    onChangePan({
      x: mouseX - worldX * nextZoom,
      y: mouseY - worldY * nextZoom,
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/voltbench-part') as PartType;
    if (!type || !PARTS_BY_TYPE[type]) return;
    const world = clientToWorld(e.clientX, e.clientY);
    const comp = createComponentInstance(type, world.x, world.y, schematic.components);
    onCommitSchematic(
      {
        ...schematic,
        components: [...schematic.components, comp],
      },
      true
    );
    onSelect([comp.id], []);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Middle mouse or Space+left click -> Pan
    if (e.button === 1 || (e.button === 0 && spacePressed)) {
      e.preventDefault();
      setPanDrag({
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
      return;
    }

    if (e.button !== 0) return;

    const world = clientToWorld(e.clientX, e.clientY);

    // If currently wiring, clicking empty space or a wire completes wire (or T-junctions onto wire!)
    if (wiring) {
      const pinHit = findNearestPin(
        world,
        wiring.from ? `${wiring.from.componentId}.${wiring.from.pinId}` : undefined
      );
      if (pinHit) {
        finishWiringAt(pinHit.pos, { componentId: pinHit.componentId, pinId: pinHit.pinId });
      } else {
        finishWiringAt(snapPoint(world));
      }
      return;
    }

    // Check if clicking on a wire
    const hitWire = schematic.wires.find((w) => pointHitsWire(world, w, 6 / zoom));
    if (hitWire) {
      if (e.shiftKey) {
        const exists = selectedWireIds.includes(hitWire.id);
        onSelect(
          selectedCompIds,
          exists
            ? selectedWireIds.filter((id) => id !== hitWire.id)
            : [...selectedWireIds, hitWire.id]
        );
      } else {
        onSelect([], [hitWire.id]);
      }
      return;
    }

    // Otherwise start marquee selection on empty canvas
    if (!e.shiftKey) {
      onSelect([], []);
    }
    setMarquee({
      startX: world.x,
      startY: world.y,
      currX: world.x,
      currY: world.y,
    });
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (panDrag) {
      onChangePan({
        x: panDrag.origPanX + (e.clientX - panDrag.startClientX),
        y: panDrag.origPanY + (e.clientY - panDrag.startClientY),
      });
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);

    if (wiring) {
      const pinHit = findNearestPin(
        world,
        wiring.from ? `${wiring.from.componentId}.${wiring.from.pinId}` : undefined
      );
      setWiring((prev) =>
        prev
          ? {
              ...prev,
              cursorPoint: pinHit ? pinHit.pos : snapPoint(world),
            }
          : null
      );
      return;
    }

    if (compDrag) {
      const dx = snapToGrid(world.x - compDrag.startWorldX);
      const dy = snapToGrid(world.y - compDrag.startWorldY);
      const hasMoved = compDrag.moved || Math.abs(dx) >= GRID_THRESHOLD || Math.abs(dy) >= GRID_THRESHOLD;

      if (hasMoved) {
        const movedIds = new Set(compDrag.origPositions.keys());
        const nextComps = schematic.components.map((c) => {
          const orig = compDrag.origPositions.get(c.id);
          if (!orig) return c;
          return {
            ...c,
            x: snapToGrid(orig.x + dx),
            y: snapToGrid(orig.y + dy),
          };
        });
        const nextWires = syncWiresToMovedComponents(schematic.wires, nextComps, movedIds);
        setCompDrag((prev) => (prev ? { ...prev, moved: true } : null));
        onCommitSchematic(
          {
            ...schematic,
            components: nextComps,
            wires: nextWires,
          },
          false // transient update until pointerup
        );
      }
      return;
    }

    if (marquee) {
      setMarquee((prev) => (prev ? { ...prev, currX: world.x, currY: world.y } : null));
      return;
    }

    // Track hovered wire for subtle highlight
    const hitWire = schematic.wires.find((w) => pointHitsWire(world, w, 6 / zoom));
    setHoveredWireId(hitWire ? hitWire.id : null);
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pressedButtonId) {
      onTransientPropChange(pressedButtonId, 'closed', false);
      setPressedButtonId(null);
    }

    if (panDrag) {
      setPanDrag(null);
      return;
    }

    if (compDrag) {
      const draggedComp = compMap.get(compDrag.compId);
      if (!compDrag.moved && draggedComp) {
        // Click without drag: toggle SPST switch directly!
        if (draggedComp.type === 'spst_switch') {
          onTransientPropChange(draggedComp.id, 'closed', !draggedComp.props.closed);
        }
      } else if (compDrag.moved) {
        // Record final move onto undo stack
        onCommitSchematic(schematic, true);
      }
      setCompDrag(null);
      return;
    }

    if (wiring) {
      const world = clientToWorld(e.clientX, e.clientY);
      const distMoved = Math.hypot(
        world.x - wiring.startPoint.x,
        world.y - wiring.startPoint.y
      );
      if (distMoved > 12) {
        const pinHit = findNearestPin(
          world,
          wiring.from ? `${wiring.from.componentId}.${wiring.from.pinId}` : undefined
        );
        if (pinHit) {
          finishWiringAt(pinHit.pos, { componentId: pinHit.componentId, pinId: pinHit.pinId });
        } else {
          finishWiringAt(snapPoint(world));
        }
      }
      return;
    }

    if (marquee) {
      const minX = Math.min(marquee.startX, marquee.currX);
      const maxX = Math.max(marquee.startX, marquee.currX);
      const minY = Math.min(marquee.startY, marquee.currY);
      const maxY = Math.max(marquee.startY, marquee.currY);

      if (maxX - minX > 4 || maxY - minY > 4) {
        const hitComps = schematic.components
          .filter((c) => c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY)
          .map((c) => c.id);
        const hitWires = schematic.wires
          .filter((w) =>
            w.points.some((pt) => pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY)
          )
          .map((w) => w.id);
        if (e.shiftKey) {
          onSelect(
            Array.from(new Set([...selectedCompIds, ...hitComps])),
            Array.from(new Set([...selectedWireIds, ...hitWires]))
          );
        } else {
          onSelect(hitComps, hitWires);
        }
      }
      setMarquee(null);
    }
  };

  const handlePinPointerDown = useCallback((
    e: React.PointerEvent,
    comp: ComponentInstance,
    pinId: string,
    worldPos: WirePoint
  ) => {
    e.stopPropagation();
    if (e.button !== 0 || spacePressed) return;

    if (wiring) {
      finishWiringAt(worldPos, { componentId: comp.id, pinId });
    } else {
      setWiring({
        startPoint: worldPos,
        from: { componentId: comp.id, pinId },
        cursorPoint: worldPos,
        horizontalFirst: true,
      });
    }
  }, [spacePressed, wiring, finishWiringAt]);

  const handlePartPointerDown = useCallback((e: React.PointerEvent, comp: ComponentInstance) => {
    e.stopPropagation();
    if (e.button !== 0 || spacePressed) return;

    if (wiring) return;

    // Push button momentary press
    if (comp.type === 'push_button') {
      setPressedButtonId(comp.id);
      onTransientPropChange(comp.id, 'closed', true);
    }

    const world = clientToWorld(e.clientX, e.clientY);
    let nextSelected = selectedCompIds;
    if (e.shiftKey) {
      nextSelected = selectedCompIds.includes(comp.id)
        ? selectedCompIds.filter((id) => id !== comp.id)
        : [...selectedCompIds, comp.id];
      onSelect(nextSelected, selectedWireIds);
    } else if (!selectedCompIds.includes(comp.id)) {
      nextSelected = [comp.id];
      onSelect(nextSelected, []);
    }

    const origPositions = new Map<string, { x: number; y: number }>();
    for (const id of nextSelected) {
      const target = compMap.get(id);
      if (target) origPositions.set(id, { x: target.x, y: target.y });
    }

    setCompDrag({
      compId: comp.id,
      startWorldX: world.x,
      startWorldY: world.y,
      origPositions,
      moved: false,
    });
  }, [spacePressed, wiring, onTransientPropChange, clientToWorld, selectedCompIds, selectedWireIds, onSelect, compMap]);

  // Pre-run fatal diagnostics banner
  const fatalDiag = solverResult && !solverResult.ok ? solverResult.diagnostics.find((d) => d.severity === 'error') : null;

  const overlayButtons: { key: keyof CanvasOverlays; label: string }[] = [
    { key: 'voltage', label: 'Voltage' },
    { key: 'current', label: 'Current' },
    { key: 'values', label: 'Values' },
    { key: 'light', label: 'Light' },
    { key: 'health', label: 'Health' },
  ];

  const wiringPreviewPoints = useMemo(() => {
    if (!wiring) return '';
    return routeOrthogonal(wiring.startPoint, wiring.cursorPoint, wiring.horizontalFirst)
      .map((p) => `${p.x},${p.y}`)
      .join(' ');
  }, [wiring]);

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={handleDrop}
      className="panel-surface relative flex-1 overflow-hidden rounded-2xl bg-white"
    >
      {/* Top-left floating Overlay Toggles */}
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-[#E4E0F0] bg-white/95 p-1 shadow-xs">
        <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
          Overlays
        </span>
        {overlayButtons.map((btn) => {
          const active = overlays[btn.key];
          return (
            <button
              key={btn.key}
              type="button"
              onClick={() => onToggleOverlay(btn.key)}
              aria-pressed={active}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#6C3BE8] ${
                active
                  ? 'bg-[#EFEAFD] text-[#6C3BE8]'
                  : 'text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530]'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Top-right Voltage Legend when Voltage overlay active */}
      {overlays.voltage && (
        <div className="pointer-events-none absolute right-3 top-3 z-20 flex items-center gap-2 rounded-xl border border-[#E4E0F0] bg-white/95 px-2.5 py-1.5 text-[10px] shadow-xs">
          <span className="font-semibold uppercase tracking-wider text-[#6E6A85]">Net V</span>
          <span className="flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-xs bg-[#1B1530]" /> 0V
          </span>
          <span className="flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-xs bg-[#0284C7]" /> ≤1.5V
          </span>
          <span className="flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-xs bg-[#1FA971]" /> ≤3.6V
          </span>
          <span className="flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-xs bg-[#6C3BE8]" /> ≤6V
          </span>
          <span className="flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-xs bg-[#D97706]" /> ≤15V
          </span>
          <span className="flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-xs bg-[#E5484D]" /> &gt;15V
          </span>
        </div>
      )}

      {/* Wiring instruction hint */}
      {wiring && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#6C3BE8]/30 bg-[#EFEAFD] px-3 py-1 text-[11px] font-medium text-[#6C3BE8]">
          Click a pin or grid point to finish wire · Tab to flip bend · Esc to cancel
        </div>
      )}

      {/* Quick wire probe bar when a single wire is selected */}
      {!wiring &&
        onSetWireProbe &&
        selectedWireIds.length === 1 &&
        selectedCompIds.length === 0 &&
        (() => {
          const selWire = schematic.wires.find((w) => w.id === selectedWireIds[0]);
          if (!selWire) return null;
          return (
            <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#E4E0F0] bg-white/95 px-3 py-1 shadow-xs">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85]">
                Wire Probe
              </span>
              <button
                type="button"
                onClick={() => onSetWireProbe(selWire.id, undefined)}
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  !selWire.probeChannel
                    ? 'bg-[#EFEAFD] text-[#6C3BE8]'
                    : 'text-[#6E6A85] hover:bg-[#F6F5FB]'
                }`}
              >
                None
              </button>
              {([1, 2, 3, 4] as ScopeChannelId[]).map((ch) => {
                const active = selWire.probeChannel === ch;
                const color = SCOPE_CHANNEL_COLORS[ch];
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => onSetWireProbe(selWire.id, active ? undefined : ch)}
                    className={`rounded-full px-2 py-0.5 font-mono-num text-[11px] font-semibold transition-colors ${
                      active ? 'text-white' : 'hover:bg-[#F6F5FB]'
                    }`}
                    style={
                      active
                        ? { backgroundColor: color }
                        : { color }
                    }
                  >
                    CH{ch}
                  </button>
                );
              })}
            </div>
          );
        })()}

      {/* Pre-run error diagnostic banner */}
      {fatalDiag && (
        <div
          role="alert"
          className="absolute bottom-3 left-3 right-3 z-20 flex items-start justify-between gap-3 rounded-xl border border-[#E5484D]/40 bg-[#FDF2F2] px-3.5 py-2.5 text-[12px] text-[#1B1530]"
        >
          <div>
            <span className="mr-2 font-semibold uppercase tracking-wider text-[#E5484D]">
              Solver Blocked
            </span>
            <span>{fatalDiag.message}</span>
          </div>
        </div>
      )}

      {/* Main SVG Schematic Canvas */}
      <svg
        ref={svgRef}
        className={`h-full w-full touch-none ${
          spacePressed || panDrag
            ? 'cursor-grab active:cursor-grabbing'
            : wiring
            ? 'cursor-crosshair'
            : 'cursor-default'
        }`}
        onWheel={handleWheel}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
      >
        <defs>
          <pattern
            id="vb-grid-minor"
            width={10 * zoom}
            height={10 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (10 * zoom)}
            y={pan.y % (10 * zoom)}
          >
            <circle cx={1} cy={1} r={0.85} fill="#DDD7EE" />
          </pattern>
          <pattern
            id="vb-grid-major"
            width={50 * zoom}
            height={50 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (50 * zoom)}
            y={pan.y % (50 * zoom)}
          >
            <rect width={50 * zoom} height={50 * zoom} fill="url(#vb-grid-minor)" />
            <circle cx={1} cy={1} r={1.3} fill="#C7BEE2" />
          </pattern>
        </defs>

        {/* Subtle 10px/50px dot grid */}
        <rect width="100%" height="100%" fill="url(#vb-grid-major)" />

        {/* World transform layer (exported to PNG/SVG) */}
        <g data-export-layer="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Wires (using precomputed segments & fast voltage lookups) */}
          {wireGeoms.map((geom) => {
            const { wire, ptsStr, segs, totalLen, midPt } = geom;
            const isSelected = selectedWireIds.includes(wire.id);
            const isHovered = hoveredWireId === wire.id;
            const netVoltage = getWireVoltageFast(geom, solverResult);
            const wireColor = isSelected
              ? '#6C3BE8'
              : overlays.voltage && solverResult?.ok
              ? getVoltageColor(netVoltage)
              : isHovered
              ? '#5B2DD0'
              : '#1B1530';

            const flowAmps = overlays.current && isRunning && solverResult?.ok
              ? getWireFlow(wire, compMap, solverResult)
              : 0;
            const absFlow = Math.abs(flowAmps);
            const showDots = absFlow > 1e-6 && totalLen > 0;

            const dots: { x: number; y: number }[] = [];
            if (showDots) {
              const speedPx = Math.max(16, Math.min(130, 32 + Math.log10(absFlow * 1000 + 1) * 32));
              const spacing = Math.max(16, Math.min(34, 34 - Math.log10(absFlow * 1000 + 1) * 7));
              const dir = flowAmps >= 0 ? 1 : -1;
              const offset = ((flowPhase * speedPx * dir) % spacing + spacing) % spacing;

              for (let d = offset; d < totalLen; d += spacing) {
                let rem = d;
                for (let si = 0; si < segs.length; si++) {
                  const s = segs[si];
                  if (rem <= s.len) {
                    const t = rem / s.len;
                    dots.push({
                      x: s.x1 + (s.x2 - s.x1) * t,
                      y: s.y1 + (s.y2 - s.y1) * t,
                    });
                    break;
                  }
                  rem -= s.len;
                }
              }
            }

            return (
              <g key={wire.id}>
                <polyline
                  points={ptsStr}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={10}
                  data-no-export="true"
                />
                {isSelected && (
                  <polyline
                    points={ptsStr}
                    fill="none"
                    stroke="#EFEAFD"
                    strokeWidth={6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    data-no-export="true"
                  />
                )}
                <polyline
                  points={ptsStr}
                  fill="none"
                  stroke={wireColor}
                  strokeWidth={isSelected ? 2.2 : 1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {dots.map((dot, idx) => (
                  <circle
                    key={idx}
                    cx={dot.x}
                    cy={dot.y}
                    r={2.5}
                    fill="#6C3BE8"
                    stroke="#FFFFFF"
                    strokeWidth={0.8}
                  />
                ))}
                {wire.probeChannel && segs.length > 0 && (() => {
                  const chColor = SCOPE_CHANNEL_COLORS[wire.probeChannel];
                  return (
                    <g transform={`translate(${midPt.x}, ${midPt.y - 12})`} pointerEvents="none">
                      <line x1={0} y1={5} x2={0} y2={12} stroke={chColor} strokeWidth={1.2} />
                      <rect
                        x={-13}
                        y={-8}
                        width={26}
                        height={14}
                        rx={4}
                        fill="#FFFFFF"
                        stroke={chColor}
                        strokeWidth={1.3}
                      />
                      <text
                        x={0}
                        y={1.5}
                        textAnchor="middle"
                        fontSize={8}
                        fontWeight={700}
                        className="font-mono-num"
                        fill={chColor}
                      >
                        CH{wire.probeChannel}
                      </text>
                    </g>
                  );
                })()}
              </g>
            );
          })}

          {/* Junction dots */}
          {junctions.map((j, idx) => (
            <circle key={`${j.x}-${j.y}-${idx}`} cx={j.x} cy={j.y} r={3.2} fill="#1B1530" />
          ))}

          {/* Wiring preview */}
          {wiring && wiringPreviewPoints && (
            <polyline
              points={wiringPreviewPoints}
              fill="none"
              stroke="#6C3BE8"
              strokeWidth={1.75}
              strokeDasharray="4 3"
              data-no-export="true"
            />
          )}

          {/* Memoized Components Layer (unchanged by 30fps flowPhase ticks) */}
          <SchematicComponentsLayer
            components={schematic.components}
            solverResult={solverResult}
            selectedCompIds={selectedCompIds}
            symbolStandard={symbolStandard}
            overlays={overlays}
            recentlyFailedIds={recentlyFailedIds}
            hoveredPin={hoveredPin}
            onPartPointerDown={handlePartPointerDown}
            onPinPointerDown={handlePinPointerDown}
            onHoverPin={setHoveredPin}
            onTransientPropChange={onTransientPropChange}
          />

          {/* Pin hover tooltip (Net name + Live voltage) */}
          {hoveredPin && (
            <g
              transform={`translate(${hoveredPin.x}, ${hoveredPin.y - 16})`}
              pointerEvents="none"
              data-no-export="true"
            >
              {(() => {
                const key = `${hoveredPin.componentId}.${hoveredPin.pinId}`;
                const netName = solverResult?.pinNetNames[key] ?? 'Unconnected';
                const v = solverResult?.ok ? solverResult.pinVoltages[key] : undefined;
                const label =
                  v !== undefined
                    ? `${hoveredPin.ref}.${hoveredPin.pinName} · ${netName} · ${v.toFixed(3)} V`
                    : `${hoveredPin.ref}.${hoveredPin.pinName} · ${netName}`;
                const w = Math.max(96, label.length * 6.1 + 14);
                return (
                  <>
                    <rect
                      x={-w / 2}
                      y={-18}
                      width={w}
                      height={19}
                      rx={5}
                      fill="#1B1530"
                    />
                    <text
                      x={0}
                      y={-5.5}
                      textAnchor="middle"
                      fontSize={9.5}
                      className="font-mono-num"
                      fill="#FFFFFF"
                    >
                      {label}
                    </text>
                  </>
                );
              })()}
            </g>
          )}

          {/* Marquee selection box */}
          {marquee && (
            <rect
              x={Math.min(marquee.startX, marquee.currX)}
              y={Math.min(marquee.startY, marquee.currY)}
              width={Math.abs(marquee.currX - marquee.startX)}
              height={Math.abs(marquee.currY - marquee.startY)}
              fill="#6C3BE8"
              fillOpacity={0.08}
              stroke="#6C3BE8"
              strokeWidth={1}
              strokeDasharray="4 2"
              data-no-export="true"
            />
          )}
        </g>
      </svg>
    </div>
  );
};

const GRID_THRESHOLD = 4;
