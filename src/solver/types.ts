export type PartType =
  | 'ground'
  | 'battery'
  | 'bench_supply'
  | 'function_gen'
  | 'resistor'
  | 'potentiometer'
  | 'capacitor'
  | 'inductor'
  | 'spst_switch'
  | 'push_button'
  | 'led'
  | 'signal_diode'
  | 'rectifier_diode'
  | 'zener_diode'
  | 'npn_bjt'
  | 'pnp_bjt'
  | 'n_mosfet'
  | 'p_mosfet'
  | 'op_amp'
  | 'logic_gate'
  | 'dc_motor'
  | 'relay'
  | 'buzzer'
  | 'fuse'
  | 'rv32i_mcu'
  | 'mcs51_mcu'
  | 'voltmeter'
  | 'ammeter'
  | 'scope_probe';

export type PartCategory =
  | 'Sources & Ground'
  | 'Passives'
  | 'Switches'
  | 'Semiconductors'
  | 'Digital & Logic'
  | 'Electromechanical'
  | 'Microcontrollers'
  | 'Instruments';

export type SymbolStandard = 'ansi' | 'iec';

export type FailureModeSetting = 'realistic' | 'warn_only' | 'off';

export type SimSpeedSetting = 0.25 | 1 | 4 | 'max';

export type LedColor = 'red' | 'green' | 'yellow' | 'blue' | 'white';

export type WaveformType = 'sine' | 'square' | 'triangle';

export type CapacitorKind = 'ceramic' | 'electrolytic';

export type LogicGateKind = 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'XOR';

export type LogicFamily = 'cmos_5v' | 'cmos_3v3';

export type TransistorRegion = 'CUTOFF' | 'ACTIVE' | 'SATURATION';

export type ScopeChannelId = 1 | 2 | 3 | 4;

export type OperatingState =
  | 'OK'
  | 'OVERLOADED'
  | 'UNDERDRIVEN'
  | 'FAILED'
  | 'CC_MODE'
  | 'OFF'
  | 'OPEN';

export interface PinDef {
  id: string;
  name: string;
  /** Local offset in world pixels (multiple of 10) */
  dx: number;
  dy: number;
  required?: boolean;
}

export interface PropDef {
  key: string;
  label: string;
  kind: 'si' | 'percent' | 'boolean' | 'select' | 'code';
  unit?: string;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  defaultValue: number | boolean | string;
}

export interface PartRatings {
  maxCurrent?: number; // Amperes
  maxVoltage?: number; // Volts
  maxPower?: number; // Watts
  minWorkingCurrent?: number; // Amperes
  fullBrightnessCurrent?: number; // Amperes
  i2tRating?: number; // A^2 * s (for Fuse)
  failureBehavior: 'none' | 'open' | 'short';
}

export interface PartDefinition {
  type: PartType;
  name: string;
  category: PartCategory;
  refPrefix: string;
  description: string;
  pins: PinDef[];
  props: PropDef[];
  ratings: PartRatings;
  bounds: { x: number; y: number; w: number; h: number };
}

export interface ComponentInstance {
  id: string;
  type: PartType;
  ref: string;
  x: number;
  y: number;
  rotation: 0 | 90 | 180 | 270;
  flipX?: boolean;
  flipY?: boolean;
  props: Record<string, number | boolean | string>;
  failed?: boolean;
  failureReason?: string;
}

export interface WirePoint {
  x: number;
  y: number;
}

export interface WireEndpoint {
  componentId: string;
  pinId: string;
}

export interface WireInstance {
  id: string;
  points: WirePoint[];
  from?: WireEndpoint;
  to?: WireEndpoint;
  probeChannel?: ScopeChannelId;
}

export interface CircuitSchematic {
  schemaVersion: number;
  name: string;
  studentName?: string;
  components: ComponentInstance[];
  wires: WireInstance[];
}

export interface DiagnosticMessage {
  severity: 'error' | 'warning' | 'info';
  code: 'NO_GROUND' | 'FLOATING_NODE' | 'VOLTAGE_LOOP' | 'SINGULAR_MATRIX' | 'UNCONNECTED_PIN' | 'CONVERGENCE';
  message: string;
  componentIds?: string[];
  netNames?: string[];
}

export interface PartTelemetry {
  componentId: string;
  voltageAcross: number;
  currentThrough: number;
  powerDissipated: number;
  terminalVoltages: Record<string, number>;
  currentPct: number;
  voltagePct: number;
  powerPct: number;
  operatingState: OperatingState;
  statusDetail: string;
  ccModeActive?: boolean;
  ledBrightness?: number; // 0..1
  region?: TransistorRegion;
  motorRpm?: number;
  motorAngleDeg?: number;
  motorStalled?: boolean;
  relayClosed?: boolean;
  logicLevel?: 'HIGH' | 'LOW' | 'INDETERMINATE';
  buzzerActive?: boolean;
  failedPins?: string[];
  pinCurrents?: Record<string, number>;
  mcu?: import('../cpu/types').McuSnapshot;
}

export interface NetInfo {
  id: number;
  name: string;
  voltage: number;
  pinKeys: string[]; // `${componentId}.${pinId}`
}

export interface SolverResult {
  ok: boolean;
  diagnostics: DiagnosticMessage[];
  nets: NetInfo[];
  pinVoltages: Record<string, number>; // `${componentId}.${pinId}` -> V
  pinNetIds: Record<string, number>;
  pinNetNames: Record<string, string>;
  telemetry: Record<string, PartTelemetry>;
  totalSupplyCurrent: number;
  totalPowerDissipated: number;
  iterations: number;
  solveTimeMs: number;
}

export interface ThermalPartState {
  energy: number; // 0..1 (1 = fails)
  i2tAccum: number; // A^2*s for fuses
  failed: boolean;
  failedAtSimMs?: number;
  failureReason?: string;
  lastWarnedOverload?: boolean;
}

export interface SimEvent {
  id: string;
  simTimeMs: number;
  severity: 'error' | 'warning' | 'info';
  componentId?: string;
  componentRef?: string;
  message: string;
}

export interface ProbeTarget {
  channel: ScopeChannelId;
  label: string;
  wireId?: string;
  componentId?: string;
  pinId?: string;
}
