import { getDefaultProgramForArch } from '../cpu/mcuPrograms';
import type { LedColor, PartDefinition, PartType, ScopeChannelId } from './types';

export interface LedModelParams {
  label: string;
  is: number; // Saturation current A
  n: number; // Ideality factor
  rs: number; // Series resistance Ohm
  vfNominal: number;
  hex: string;
  glowRgb: string;
}

export const SCOPE_CHANNEL_COLORS: Record<ScopeChannelId, string> = {
  1: '#6C3BE8', // Violet
  2: '#0284C7', // Azure Blue
  3: '#1FA971', // Emerald Green
  4: '#D97706', // Amber
};

export const LED_MODELS: Record<LedColor, LedModelParams> = {
  red: {
    label: 'Red (630 nm)',
    is: 2.33e-21,
    n: 1.8,
    rs: 5,
    vfNominal: 2.0,
    hex: '#E5484D',
    glowRgb: '229, 72, 77',
  },
  green: {
    label: 'Green (525 nm)',
    is: 1.2e-22,
    n: 1.9,
    rs: 6,
    vfNominal: 2.15,
    hex: '#1FA971',
    glowRgb: '31, 169, 113',
  },
  yellow: {
    label: 'Yellow (590 nm)',
    is: 8.5e-22,
    n: 1.85,
    rs: 5,
    vfNominal: 2.05,
    hex: '#E8A317',
    glowRgb: '232, 163, 23',
  },
  blue: {
    label: 'Blue (470 nm)',
    is: 1.4e-26,
    n: 2.3,
    rs: 8,
    vfNominal: 3.1,
    hex: '#2563EB',
    glowRgb: '37, 99, 235',
  },
  white: {
    label: 'White (5500 K)',
    is: 4.5e-27,
    n: 2.35,
    rs: 8,
    vfNominal: 3.2,
    hex: '#F8FAFC',
    glowRgb: '255, 244, 214',
  },
};

export const PARTS_CATALOG: PartDefinition[] = [
  {
    type: 'ground',
    name: 'Ground',
    category: 'Sources & Ground',
    refPrefix: 'GND',
    description: '0 V reference node required for all circuit simulations.',
    pins: [{ id: 'gnd', name: 'GND', dx: 0, dy: -20, required: true }],
    props: [],
    ratings: { failureBehavior: 'none' },
    bounds: { x: -20, y: -20, w: 40, h: 40 },
  },
  {
    type: 'battery',
    name: 'DC Battery',
    category: 'Sources & Ground',
    refPrefix: 'V',
    description: 'DC voltage source with configurable internal series resistance.',
    pins: [
      { id: 'pos', name: '+', dx: 0, dy: -30, required: true },
      { id: 'neg', name: '-', dx: 0, dy: 30, required: true },
    ],
    props: [
      { key: 'voltage', label: 'Voltage', kind: 'si', unit: 'V', min: -1000, max: 1000, defaultValue: 5 },
      { key: 'internalResistance', label: 'Internal R', kind: 'si', unit: 'Ω', min: 0.001, max: 1e6, defaultValue: 0.1 },
      { key: 'maxCurrent', label: 'Max Current', kind: 'si', unit: 'A', min: 0.01, max: 100, defaultValue: 2 },
    ],
    ratings: {
      maxCurrent: 2,
      maxVoltage: 60,
      failureBehavior: 'open',
    },
    bounds: { x: -25, y: -30, w: 50, h: 60 },
  },
  {
    type: 'bench_supply',
    name: 'Bench Power Supply',
    category: 'Sources & Ground',
    refPrefix: 'PSU',
    description: 'Regulated DC supply with Constant-Voltage (CV) and Constant-Current (CC) limiting.',
    pins: [
      { id: 'pos', name: '+', dx: 40, dy: -10, required: true },
      { id: 'neg', name: '-', dx: 40, dy: 10, required: true },
    ],
    props: [
      { key: 'voltage', label: 'Set Voltage', kind: 'si', unit: 'V', min: 0, max: 60, defaultValue: 5 },
      { key: 'currentLimit', label: 'Current Limit', kind: 'si', unit: 'A', min: 0.001, max: 20, defaultValue: 0.5 },
      { key: 'enabled', label: 'Output Enabled', kind: 'boolean', defaultValue: true },
    ],
    ratings: {
      maxVoltage: 60,
      maxCurrent: 20,
      failureBehavior: 'none',
    },
    bounds: { x: -30, y: -25, w: 70, h: 50 },
  },
  {
    type: 'function_gen',
    name: 'Function Generator',
    category: 'Sources & Ground',
    refPrefix: 'FG',
    description: 'Time-varying signal source (sine, square, triangle) with DC offset and output impedance.',
    pins: [
      { id: 'pos', name: '+', dx: 40, dy: -10, required: true },
      { id: 'neg', name: '-', dx: 40, dy: 10, required: true },
    ],
    props: [
      {
        key: 'waveform',
        label: 'Waveform',
        kind: 'select',
        options: [
          { value: 'sine', label: 'Sine Wave' },
          { value: 'square', label: 'Square Wave' },
          { value: 'triangle', label: 'Triangle Wave' },
        ],
        defaultValue: 'sine',
      },
      { key: 'frequency', label: 'Frequency', kind: 'si', unit: 'Hz', min: 0.1, max: 1e6, defaultValue: 1000 },
      { key: 'amplitude', label: 'Amplitude (Peak)', kind: 'si', unit: 'V', min: 0, max: 60, defaultValue: 2.5 },
      { key: 'offset', label: 'DC Offset', kind: 'si', unit: 'V', min: -60, max: 60, defaultValue: 2.5 },
      { key: 'dutyCycle', label: 'Duty Cycle (Square)', kind: 'percent', unit: '%', min: 5, max: 95, defaultValue: 50 },
      { key: 'outputImpedance', label: 'Output Impedance', kind: 'si', unit: 'Ω', min: 0.01, max: 10000, defaultValue: 0.1 },
      { key: 'enabled', label: 'Output Enabled', kind: 'boolean', defaultValue: true },
    ],
    ratings: {
      maxVoltage: 60,
      maxCurrent: 2,
      failureBehavior: 'none',
    },
    bounds: { x: -30, y: -25, w: 70, h: 50 },
  },
  {
    type: 'resistor',
    name: 'Resistor',
    category: 'Passives',
    refPrefix: 'R',
    description: 'Linear ohmic resistor with configurable power rating.',
    pins: [
      { id: 'a', name: '1', dx: -40, dy: 0, required: true },
      { id: 'b', name: '2', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'resistance', label: 'Resistance', kind: 'si', unit: 'Ω', min: 0.01, max: 1e9, defaultValue: 1000 },
      { key: 'powerRating', label: 'Power Rating', kind: 'si', unit: 'W', min: 0.01, max: 1000, defaultValue: 0.25 },
    ],
    ratings: {
      maxPower: 0.25,
      maxVoltage: 250,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -18, w: 80, h: 36 },
  },
  {
    type: 'potentiometer',
    name: 'Potentiometer',
    category: 'Passives',
    refPrefix: 'RV',
    description: 'Three-terminal variable voltage divider.',
    pins: [
      { id: 'a', name: 'A', dx: -40, dy: 0, required: true },
      { id: 'wiper', name: 'W', dx: 0, dy: -30, required: false },
      { id: 'b', name: 'B', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'resistance', label: 'Total Resistance', kind: 'si', unit: 'Ω', min: 1, max: 1e8, defaultValue: 10000 },
      { key: 'wiper', label: 'Wiper Position', kind: 'percent', unit: '%', min: 0, max: 100, defaultValue: 50 },
      { key: 'powerRating', label: 'Power Rating', kind: 'si', unit: 'W', min: 0.05, max: 50, defaultValue: 0.25 },
    ],
    ratings: {
      maxPower: 0.25,
      maxVoltage: 200,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -30, w: 80, h: 48 },
  },
  {
    type: 'capacitor',
    name: 'Capacitor',
    category: 'Passives',
    refPrefix: 'C',
    description: 'Ceramic or electrolytic capacitor with ESR and voltage breakdown rating; fails shorted.',
    pins: [
      { id: 'a', name: '+', dx: -30, dy: 0, required: true },
      { id: 'b', name: '-', dx: 30, dy: 0, required: true },
    ],
    props: [
      { key: 'capacitance', label: 'Capacitance', kind: 'si', unit: 'F', min: 1e-12, max: 10, defaultValue: 1e-6 },
      { key: 'esr', label: 'ESR', kind: 'si', unit: 'Ω', min: 0, max: 1000, defaultValue: 0.05 },
      {
        key: 'kind',
        label: 'Type',
        kind: 'select',
        options: [
          { value: 'ceramic', label: 'Ceramic (Non-polarized)' },
          { value: 'electrolytic', label: 'Electrolytic (Polarized)' },
        ],
        defaultValue: 'ceramic',
      },
      { key: 'maxVoltage', label: 'Voltage Rating', kind: 'si', unit: 'V', min: 1, max: 1000, defaultValue: 50 },
      { key: 'initialVoltage', label: 'Initial Voltage', kind: 'si', unit: 'V', min: -500, max: 500, defaultValue: 0 },
    ],
    ratings: {
      maxVoltage: 50,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -20, w: 60, h: 40 },
  },
  {
    type: 'inductor',
    name: 'Inductor',
    category: 'Passives',
    refPrefix: 'L',
    description: 'Magnetic coil with series DCR and saturation current rating.',
    pins: [
      { id: 'a', name: '1', dx: -40, dy: 0, required: true },
      { id: 'b', name: '2', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'inductance', label: 'Inductance', kind: 'si', unit: 'H', min: 1e-9, max: 100, defaultValue: 10e-3 },
      { key: 'dcr', label: 'Series DCR', kind: 'si', unit: 'Ω', min: 0, max: 1000, defaultValue: 0.1 },
      { key: 'maxCurrent', label: 'Saturation Current', kind: 'si', unit: 'A', min: 0.01, max: 100, defaultValue: 1 },
      { key: 'initialCurrent', label: 'Initial Current', kind: 'si', unit: 'A', min: -100, max: 100, defaultValue: 0 },
    ],
    ratings: {
      maxCurrent: 1,
      maxVoltage: 250,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -18, w: 80, h: 36 },
  },
  {
    type: 'fuse',
    name: 'Fuse',
    category: 'Passives',
    refPrefix: 'F',
    description: 'Overcurrent protection link; opens permanently when I²t energy exceeds rating.',
    pins: [
      { id: 'a', name: '1', dx: -40, dy: 0, required: true },
      { id: 'b', name: '2', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'currentRating', label: 'Current Rating', kind: 'si', unit: 'A', min: 0.01, max: 50, defaultValue: 0.5 },
      { key: 'i2tRating', label: 'I²t Rating', kind: 'si', unit: 'A²s', min: 1e-4, max: 100, defaultValue: 0.05 },
    ],
    ratings: {
      maxCurrent: 0.5,
      i2tRating: 0.05,
      maxVoltage: 250,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -16, w: 80, h: 32 },
  },
  {
    type: 'spst_switch',
    name: 'SPST Switch',
    category: 'Switches',
    refPrefix: 'SW',
    description: 'Single-pole single-throw latching toggle switch.',
    pins: [
      { id: 'a', name: '1', dx: -30, dy: 0, required: true },
      { id: 'b', name: '2', dx: 30, dy: 0, required: true },
    ],
    props: [
      { key: 'closed', label: 'Closed', kind: 'boolean', defaultValue: false },
      { key: 'maxCurrent', label: 'Max Current', kind: 'si', unit: 'A', min: 0.1, max: 50, defaultValue: 2 },
    ],
    ratings: {
      maxCurrent: 2,
      maxVoltage: 250,
      failureBehavior: 'open',
    },
    bounds: { x: -30, y: -20, w: 60, h: 36 },
  },
  {
    type: 'push_button',
    name: 'Push Button',
    category: 'Switches',
    refPrefix: 'PB',
    description: 'Momentary normally-open push button. Hold on canvas to close.',
    pins: [
      { id: 'a', name: '1', dx: -30, dy: 0, required: true },
      { id: 'b', name: '2', dx: 30, dy: 0, required: true },
    ],
    props: [
      { key: 'closed', label: 'Pressed', kind: 'boolean', defaultValue: false },
      { key: 'maxCurrent', label: 'Max Current', kind: 'si', unit: 'A', min: 0.05, max: 20, defaultValue: 1 },
    ],
    ratings: {
      maxCurrent: 1,
      maxVoltage: 100,
      failureBehavior: 'open',
    },
    bounds: { x: -30, y: -22, w: 60, h: 38 },
  },
  {
    type: 'led',
    name: 'LED',
    category: 'Semiconductors',
    refPrefix: 'D',
    description: 'Light-emitting diode. Glows proportional to forward current; burns above 30 mA.',
    pins: [
      { id: 'anode', name: 'A (+)', dx: -30, dy: 0, required: true },
      { id: 'cathode', name: 'K (-)', dx: 30, dy: 0, required: true },
    ],
    props: [
      {
        key: 'color',
        label: 'Color',
        kind: 'select',
        options: [
          { value: 'red', label: 'Red (2.0 V)' },
          { value: 'green', label: 'Green (2.15 V)' },
          { value: 'yellow', label: 'Yellow (2.05 V)' },
          { value: 'blue', label: 'Blue (3.1 V)' },
          { value: 'white', label: 'White (3.2 V)' },
        ],
        defaultValue: 'red',
      },
      { key: 'maxCurrent', label: 'Max Current', kind: 'si', unit: 'A', min: 0.005, max: 0.5, defaultValue: 0.03 },
    ],
    ratings: {
      maxCurrent: 0.03,
      maxVoltage: 5,
      maxPower: 0.1,
      minWorkingCurrent: 0.001,
      fullBrightnessCurrent: 0.02,
      failureBehavior: 'open',
    },
    bounds: { x: -30, y: -20, w: 60, h: 40 },
  },
  {
    type: 'signal_diode',
    name: 'Signal Diode',
    category: 'Semiconductors',
    refPrefix: 'D',
    description: 'Fast switching signal diode (1N4148 class). Conducts above ~0.65 V; fails shorted on overload.',
    pins: [
      { id: 'anode', name: 'A', dx: -30, dy: 0, required: true },
      { id: 'cathode', name: 'K', dx: 30, dy: 0, required: true },
    ],
    props: [
      { key: 'maxCurrent', label: 'Max Current', kind: 'si', unit: 'A', min: 0.01, max: 2, defaultValue: 0.2 },
      { key: 'maxReverseVoltage', label: 'Max PIV', kind: 'si', unit: 'V', min: 5, max: 200, defaultValue: 75 },
    ],
    ratings: {
      maxCurrent: 0.2,
      maxVoltage: 75,
      maxPower: 0.5,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -16, w: 60, h: 32 },
  },
  {
    type: 'rectifier_diode',
    name: 'Rectifier Diode',
    category: 'Semiconductors',
    refPrefix: 'D',
    description: 'Power rectifier diode (1N4007 class) for AC rectification and flyback clamping; 1 A rating.',
    pins: [
      { id: 'anode', name: 'A', dx: -30, dy: 0, required: true },
      { id: 'cathode', name: 'K', dx: 30, dy: 0, required: true },
    ],
    props: [
      { key: 'maxCurrent', label: 'Max Current', kind: 'si', unit: 'A', min: 0.1, max: 20, defaultValue: 1.0 },
      { key: 'maxReverseVoltage', label: 'Max PIV', kind: 'si', unit: 'V', min: 20, max: 1200, defaultValue: 400 },
    ],
    ratings: {
      maxCurrent: 1.0,
      maxVoltage: 400,
      maxPower: 1.5,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -16, w: 60, h: 32 },
  },
  {
    type: 'zener_diode',
    name: 'Zener Diode',
    category: 'Semiconductors',
    refPrefix: 'DZ',
    description: 'Reverse-breakdown voltage regulator diode clamping reverse voltage near Vz.',
    pins: [
      { id: 'anode', name: 'A', dx: -30, dy: 0, required: true },
      { id: 'cathode', name: 'K', dx: 30, dy: 0, required: true },
    ],
    props: [
      { key: 'zenerVoltage', label: 'Zener Voltage (Vz)', kind: 'si', unit: 'V', min: 1.8, max: 100, defaultValue: 5.1 },
      { key: 'maxPower', label: 'Max Power', kind: 'si', unit: 'W', min: 0.1, max: 10, defaultValue: 0.5 },
    ],
    ratings: {
      maxCurrent: 0.2,
      maxPower: 0.5,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -16, w: 60, h: 32 },
  },
  {
    type: 'npn_bjt',
    name: 'NPN BJT',
    category: 'Semiconductors',
    refPrefix: 'Q',
    description: 'NPN bipolar junction transistor (2N2222 / BC547 class) with Ebers-Moll junction physics.',
    pins: [
      { id: 'base', name: 'B', dx: -30, dy: 0, required: true },
      { id: 'collector', name: 'C', dx: 20, dy: -30, required: true },
      { id: 'emitter', name: 'E', dx: 20, dy: 30, required: true },
    ],
    props: [
      { key: 'beta', label: 'Current Gain (β / hFE)', kind: 'si', unit: '', min: 10, max: 1000, defaultValue: 100 },
      { key: 'maxCurrent', label: 'Max Ic', kind: 'si', unit: 'A', min: 0.05, max: 20, defaultValue: 0.5 },
      { key: 'maxVoltage', label: 'Max Vce', kind: 'si', unit: 'V', min: 5, max: 200, defaultValue: 40 },
      { key: 'maxPower', label: 'Max Power', kind: 'si', unit: 'W', min: 0.1, max: 50, defaultValue: 0.625 },
    ],
    ratings: {
      maxCurrent: 0.5,
      maxVoltage: 40,
      maxPower: 0.625,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -30, w: 56, h: 60 },
  },
  {
    type: 'pnp_bjt',
    name: 'PNP BJT',
    category: 'Semiconductors',
    refPrefix: 'Q',
    description: 'PNP bipolar junction transistor (2N2907 / BC557 class) for high-side amplification and switching.',
    pins: [
      { id: 'base', name: 'B', dx: -30, dy: 0, required: true },
      { id: 'emitter', name: 'E', dx: 20, dy: -30, required: true },
      { id: 'collector', name: 'C', dx: 20, dy: 30, required: true },
    ],
    props: [
      { key: 'beta', label: 'Current Gain (β / hFE)', kind: 'si', unit: '', min: 10, max: 1000, defaultValue: 100 },
      { key: 'maxCurrent', label: 'Max |Ic|', kind: 'si', unit: 'A', min: 0.05, max: 20, defaultValue: 0.5 },
      { key: 'maxVoltage', label: 'Max |Vce|', kind: 'si', unit: 'V', min: 5, max: 200, defaultValue: 40 },
      { key: 'maxPower', label: 'Max Power', kind: 'si', unit: 'W', min: 0.1, max: 50, defaultValue: 0.625 },
    ],
    ratings: {
      maxCurrent: 0.5,
      maxVoltage: 40,
      maxPower: 0.625,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -30, w: 56, h: 60 },
  },
  {
    type: 'n_mosfet',
    name: 'N-MOSFET',
    category: 'Semiconductors',
    refPrefix: 'M',
    description: 'N-channel enhancement MOSFET with Level-1 channel conduction and integral body diode.',
    pins: [
      { id: 'gate', name: 'G', dx: -30, dy: 0, required: true },
      { id: 'drain', name: 'D', dx: 20, dy: -30, required: true },
      { id: 'source', name: 'S', dx: 20, dy: 30, required: true },
    ],
    props: [
      { key: 'vth', label: 'Threshold (Vth)', kind: 'si', unit: 'V', min: 0.4, max: 10, defaultValue: 2.0 },
      { key: 'kp', label: 'Transconductance (Kp)', kind: 'si', unit: 'A/V²', min: 0.01, max: 50, defaultValue: 1.2 },
      { key: 'maxCurrent', label: 'Max Id', kind: 'si', unit: 'A', min: 0.1, max: 100, defaultValue: 5 },
      { key: 'maxVoltage', label: 'Max Vds', kind: 'si', unit: 'V', min: 10, max: 600, defaultValue: 60 },
      { key: 'maxPower', label: 'Max Power', kind: 'si', unit: 'W', min: 0.2, max: 100, defaultValue: 2 },
    ],
    ratings: {
      maxCurrent: 5,
      maxVoltage: 60,
      maxPower: 2,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -30, w: 56, h: 60 },
  },
  {
    type: 'p_mosfet',
    name: 'P-MOSFET',
    category: 'Semiconductors',
    refPrefix: 'M',
    description: 'P-channel enhancement MOSFET for high-side switching with integral body diode.',
    pins: [
      { id: 'gate', name: 'G', dx: -30, dy: 0, required: true },
      { id: 'source', name: 'S', dx: 20, dy: -30, required: true },
      { id: 'drain', name: 'D', dx: 20, dy: 30, required: true },
    ],
    props: [
      { key: 'vth', label: 'Threshold |Vth|', kind: 'si', unit: 'V', min: 0.4, max: 10, defaultValue: 2.0 },
      { key: 'kp', label: 'Transconductance (Kp)', kind: 'si', unit: 'A/V²', min: 0.01, max: 50, defaultValue: 1.0 },
      { key: 'maxCurrent', label: 'Max |Id|', kind: 'si', unit: 'A', min: 0.1, max: 100, defaultValue: 4 },
      { key: 'maxVoltage', label: 'Max |Vds|', kind: 'si', unit: 'V', min: 10, max: 600, defaultValue: 60 },
      { key: 'maxPower', label: 'Max Power', kind: 'si', unit: 'W', min: 0.2, max: 100, defaultValue: 2 },
    ],
    ratings: {
      maxCurrent: 4,
      maxVoltage: 60,
      maxPower: 2,
      failureBehavior: 'short',
    },
    bounds: { x: -30, y: -30, w: 56, h: 60 },
  },
  {
    type: 'op_amp',
    name: 'Op-Amp',
    category: 'Semiconductors',
    refPrefix: 'U',
    description: 'Operational amplifier with differential input impedance, open-loop gain, and supply rail clipping.',
    pins: [
      { id: 'in_pos', name: '+', dx: -40, dy: -10, required: true },
      { id: 'in_neg', name: '−', dx: -40, dy: 10, required: true },
      { id: 'vcc', name: 'V+', dx: 0, dy: -30, required: true },
      { id: 'vee', name: 'V−', dx: 0, dy: 30, required: true },
      { id: 'out', name: 'OUT', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'gain', label: 'Open-Loop Gain (Aol)', kind: 'si', unit: '', min: 100, max: 1e7, defaultValue: 100000 },
      { key: 'maxVoltage', label: 'Max Supply Span', kind: 'si', unit: 'V', min: 5, max: 60, defaultValue: 36 },
      { key: 'maxCurrent', label: 'Max Output I', kind: 'si', unit: 'A', min: 0.005, max: 0.5, defaultValue: 0.04 },
    ],
    ratings: {
      maxCurrent: 0.04,
      maxVoltage: 36,
      maxPower: 0.5,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -30, w: 80, h: 60 },
  },
  {
    type: 'logic_gate',
    name: 'Logic Gate',
    category: 'Digital & Logic',
    refPrefix: 'U',
    description: 'Configurable CMOS logic gate (AND, OR, NOT, NAND, NOR, XOR) with realistic drive resistance.',
    pins: [
      { id: 'in_a', name: 'A', dx: -40, dy: -10, required: true },
      { id: 'in_b', name: 'B', dx: -40, dy: 10, required: false },
      { id: 'out', name: 'Y', dx: 40, dy: 0, required: true },
    ],
    props: [
      {
        key: 'gateType',
        label: 'Gate Function',
        kind: 'select',
        options: [
          { value: 'AND', label: 'AND' },
          { value: 'OR', label: 'OR' },
          { value: 'NOT', label: 'NOT (Inverter)' },
          { value: 'NAND', label: 'NAND' },
          { value: 'NOR', label: 'NOR' },
          { value: 'XOR', label: 'XOR' },
        ],
        defaultValue: 'AND',
      },
      {
        key: 'logicFamily',
        label: 'Logic Family',
        kind: 'select',
        options: [
          { value: 'cmos_5v', label: '5 V CMOS' },
          { value: 'cmos_3v3', label: '3.3 V CMOS' },
        ],
        defaultValue: 'cmos_5v',
      },
      { key: 'maxCurrent', label: 'Max Output I', kind: 'si', unit: 'A', min: 0.005, max: 0.2, defaultValue: 0.05 },
    ],
    ratings: {
      maxCurrent: 0.05,
      maxVoltage: 6.5,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -22, w: 80, h: 44 },
  },
  {
    type: 'dc_motor',
    name: 'DC Motor',
    category: 'Electromechanical',
    refPrefix: 'MOT',
    description: 'Permanent-magnet DC motor with armature R/L, rotational inertia, back-EMF, and stall physics.',
    pins: [
      { id: 'pos', name: '+', dx: -40, dy: 0, required: true },
      { id: 'neg', name: '−', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'nominalVoltage', label: 'Nominal Voltage', kind: 'si', unit: 'V', min: 1, max: 48, defaultValue: 6 },
      { key: 'armatureResistance', label: 'Armature R', kind: 'si', unit: 'Ω', min: 0.2, max: 200, defaultValue: 4 },
      { key: 'armatureInductance', label: 'Armature L', kind: 'si', unit: 'H', min: 1e-5, max: 1, defaultValue: 2e-3 },
      { key: 'ke', label: 'Back-EMF (Ke)', kind: 'si', unit: 'V·s/rad', min: 0.001, max: 0.5, defaultValue: 0.015 },
      { key: 'loadTorque', label: 'Load Torque', kind: 'si', unit: 'mN·m', min: 0, max: 100, defaultValue: 0 },
      { key: 'maxCurrent', label: 'Max Current', kind: 'si', unit: 'A', min: 0.1, max: 20, defaultValue: 1.5 },
    ],
    ratings: {
      maxCurrent: 1.5,
      maxVoltage: 12,
      maxPower: 10,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -24, w: 80, h: 48 },
  },
  {
    type: 'relay',
    name: 'SPDT Relay',
    category: 'Electromechanical',
    refPrefix: 'K',
    description: 'Electromechanical relay with coil pull-in and drop-out hysteresis driving SPDT contacts.',
    pins: [
      { id: 'coil_a', name: 'C+', dx: -40, dy: -20, required: true },
      { id: 'coil_b', name: 'C−', dx: -40, dy: 20, required: true },
      { id: 'no', name: 'NO', dx: 40, dy: -20, required: false },
      { id: 'com', name: 'COM', dx: 40, dy: 0, required: true },
      { id: 'nc', name: 'NC', dx: 40, dy: 20, required: false },
    ],
    props: [
      { key: 'coilResistance', label: 'Coil Resistance', kind: 'si', unit: 'Ω', min: 10, max: 5000, defaultValue: 120 },
      { key: 'pullInVoltage', label: 'Pull-In Voltage', kind: 'si', unit: 'V', min: 0.5, max: 48, defaultValue: 3.5 },
      { key: 'dropOutVoltage', label: 'Drop-Out Voltage', kind: 'si', unit: 'V', min: 0.1, max: 24, defaultValue: 1.2 },
      { key: 'maxVoltage', label: 'Max Coil V', kind: 'si', unit: 'V', min: 3, max: 60, defaultValue: 12 },
      { key: 'maxCurrent', label: 'Max Contact I', kind: 'si', unit: 'A', min: 0.2, max: 30, defaultValue: 5 },
    ],
    ratings: {
      maxCurrent: 5,
      maxVoltage: 12,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -28, w: 80, h: 56 },
  },
  {
    type: 'buzzer',
    name: 'Buzzer',
    category: 'Electromechanical',
    refPrefix: 'BZ',
    description: 'Active DC buzzer; silent below activation threshold and fails open on overvoltage.',
    pins: [
      { id: 'pos', name: '+', dx: -30, dy: 0, required: true },
      { id: 'neg', name: '−', dx: 30, dy: 0, required: true },
    ],
    props: [
      { key: 'minVoltage', label: 'Turn-On Voltage', kind: 'si', unit: 'V', min: 0.5, max: 12, defaultValue: 2.0 },
      { key: 'maxVoltage', label: 'Max Voltage', kind: 'si', unit: 'V', min: 3, max: 48, defaultValue: 12 },
      { key: 'resistance', label: 'Resistance', kind: 'si', unit: 'Ω', min: 10, max: 2000, defaultValue: 120 },
      { key: 'frequency', label: 'Tone Freq', kind: 'si', unit: 'Hz', min: 200, max: 8000, defaultValue: 2400 },
    ],
    ratings: {
      maxCurrent: 0.15,
      maxVoltage: 12,
      maxPower: 1.5,
      failureBehavior: 'open',
    },
    bounds: { x: -30, y: -22, w: 60, h: 44 },
  },
  {
    type: 'rv32i_mcu',
    name: 'RISC-V MCU (RV32I)',
    category: 'Microcontrollers',
    refPrefix: 'U',
    description:
      '32-bit RISC-V (RV32I) microcontroller with 8 GPIO pins, 2× hardware PWM, 2× 10-bit ADC, Timer/INT0 IRQ, UART, and brown-out reset.',
    pins: [
      { id: 'vcc', name: 'VCC', dx: -60, dy: -50, required: true },
      { id: 'gnd', name: 'GND', dx: -60, dy: -30, required: true },
      { id: 'a0', name: 'ADC0', dx: -60, dy: -10, required: false },
      { id: 'a1', name: 'ADC1', dx: -60, dy: 10, required: false },
      { id: 'rx', name: 'RX', dx: -60, dy: 30, required: false },
      { id: 'tx', name: 'TX', dx: -60, dy: 50, required: false },
      { id: 'p0', name: 'P0', dx: 60, dy: -70, required: false },
      { id: 'p1', name: 'P1', dx: 60, dy: -50, required: false },
      { id: 'p2', name: 'P2/PWM0', dx: 60, dy: -30, required: false },
      { id: 'p3', name: 'P3/PWM1', dx: 60, dy: -10, required: false },
      { id: 'p4', name: 'P4/INT0', dx: 60, dy: 10, required: false },
      { id: 'p5', name: 'P5', dx: 60, dy: 30, required: false },
      { id: 'p6', name: 'P6', dx: 60, dy: 50, required: false },
      { id: 'p7', name: 'P7', dx: 60, dy: 70, required: false },
    ],
    props: [
      {
        key: 'clockHz',
        label: 'Clock Frequency',
        kind: 'select',
        options: [
          { value: '100', label: '100 Hz (Slow Visual)' },
          { value: '1000', label: '1 kHz' },
          { value: '10000', label: '10 kHz' },
          { value: '100000', label: '100 kHz' },
          { value: '1000000', label: '1 MHz' },
        ],
        defaultValue: '10000',
      },
      { key: 'vBrownOut', label: 'Brown-Out Threshold', kind: 'si', unit: 'V', min: 1.2, max: 4.8, defaultValue: 2.7 },
      { key: 'maxVoltage', label: 'Max Supply Voltage', kind: 'si', unit: 'V', min: 3.3, max: 12, defaultValue: 6.0 },
      { key: 'maxPinCurrent', label: 'Max Pin Current', kind: 'si', unit: 'A', min: 0.005, max: 0.1, defaultValue: 0.025 },
      { key: 'pinResistance', label: 'Pin Output R', kind: 'si', unit: 'Ω', min: 10, max: 1000, defaultValue: 100 },
      { key: 'program', label: 'Assembly Program', kind: 'code', defaultValue: getDefaultProgramForArch('rv32i') },
    ],
    ratings: {
      maxCurrent: 0.15,
      maxVoltage: 6.0,
      maxPower: 0.75,
      failureBehavior: 'open',
    },
    bounds: { x: -60, y: -82, w: 120, h: 164 },
  },
  {
    type: 'mcs51_mcu',
    name: '8051 MCU (CISC)',
    category: 'Microcontrollers',
    refPrefix: 'U',
    description:
      '8-bit CISC 8051 microcontroller with Port 1 (P1.0–P1.7), 2× PWM, 10-bit ADC, Timer0/INT0, UART (SBUF), IDL sleep, and brown-out reset.',
    pins: [
      { id: 'vcc', name: 'VCC', dx: -60, dy: -50, required: true },
      { id: 'gnd', name: 'GND', dx: -60, dy: -30, required: true },
      { id: 'a0', name: 'ADC0', dx: -60, dy: -10, required: false },
      { id: 'a1', name: 'ADC1', dx: -60, dy: 10, required: false },
      { id: 'rx', name: 'RX', dx: -60, dy: 30, required: false },
      { id: 'tx', name: 'TX', dx: -60, dy: 50, required: false },
      { id: 'p0', name: 'P1.0', dx: 60, dy: -70, required: false },
      { id: 'p1', name: 'P1.1', dx: 60, dy: -50, required: false },
      { id: 'p2', name: 'P1.2/PWM0', dx: 60, dy: -30, required: false },
      { id: 'p3', name: 'P1.3/PWM1', dx: 60, dy: -10, required: false },
      { id: 'p4', name: 'P1.4/INT0', dx: 60, dy: 10, required: false },
      { id: 'p5', name: 'P1.5', dx: 60, dy: 30, required: false },
      { id: 'p6', name: 'P1.6', dx: 60, dy: 50, required: false },
      { id: 'p7', name: 'P1.7', dx: 60, dy: 70, required: false },
    ],
    props: [
      {
        key: 'clockHz',
        label: 'Clock Frequency',
        kind: 'select',
        options: [
          { value: '100', label: '100 Hz (Slow Visual)' },
          { value: '1000', label: '1 kHz' },
          { value: '10000', label: '10 kHz' },
          { value: '100000', label: '100 kHz' },
          { value: '1000000', label: '1 MHz' },
        ],
        defaultValue: '10000',
      },
      { key: 'vBrownOut', label: 'Brown-Out Threshold', kind: 'si', unit: 'V', min: 1.2, max: 4.8, defaultValue: 2.7 },
      { key: 'maxVoltage', label: 'Max Supply Voltage', kind: 'si', unit: 'V', min: 3.3, max: 12, defaultValue: 6.0 },
      { key: 'maxPinCurrent', label: 'Max Pin Current', kind: 'si', unit: 'A', min: 0.005, max: 0.1, defaultValue: 0.025 },
      { key: 'pinResistance', label: 'Pin Output R', kind: 'si', unit: 'Ω', min: 10, max: 1000, defaultValue: 100 },
      { key: 'program', label: 'Assembly Program', kind: 'code', defaultValue: getDefaultProgramForArch('mcs51') },
    ],
    ratings: {
      maxCurrent: 0.15,
      maxVoltage: 6.0,
      maxPower: 0.75,
      failureBehavior: 'open',
    },
    bounds: { x: -60, y: -82, w: 120, h: 164 },
  },
  {
    type: 'voltmeter',
    name: 'Voltmeter',
    category: 'Instruments',
    refPrefix: 'VM',
    description: 'High-impedance (10 MΩ) voltmeter showing voltage from + to −.',
    pins: [
      { id: 'pos', name: '+', dx: -40, dy: 0, required: true },
      { id: 'neg', name: '-', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'maxVoltage', label: 'Max Range', kind: 'si', unit: 'V', min: 1, max: 1000, defaultValue: 300 },
    ],
    ratings: {
      maxVoltage: 300,
      failureBehavior: 'none',
    },
    bounds: { x: -40, y: -24, w: 80, h: 48 },
  },
  {
    type: 'ammeter',
    name: 'Ammeter',
    category: 'Instruments',
    refPrefix: 'AM',
    description: 'Low-burden (10 mΩ) ammeter measuring current flowing from + to −.',
    pins: [
      { id: 'pos', name: '+', dx: -40, dy: 0, required: true },
      { id: 'neg', name: '-', dx: 40, dy: 0, required: true },
    ],
    props: [
      { key: 'maxCurrent', label: 'Max Range', kind: 'si', unit: 'A', min: 0.01, max: 100, defaultValue: 5 },
    ],
    ratings: {
      maxCurrent: 5,
      failureBehavior: 'open',
    },
    bounds: { x: -40, y: -24, w: 80, h: 48 },
  },
  {
    type: 'scope_probe',
    name: 'Scope Probe',
    category: 'Instruments',
    refPrefix: 'PR',
    description: 'Oscilloscope voltage probe (Channels 1–4) referencing Ground.',
    pins: [{ id: 'in', name: 'IN', dx: 0, dy: 20, required: true }],
    props: [
      {
        key: 'channel',
        label: 'Channel',
        kind: 'select',
        options: [
          { value: '1', label: 'CH1 (Violet)' },
          { value: '2', label: 'CH2 (Blue)' },
          { value: '3', label: 'CH3 (Green)' },
          { value: '4', label: 'CH4 (Amber)' },
        ],
        defaultValue: '1',
      },
    ],
    ratings: { failureBehavior: 'none' },
    bounds: { x: -18, y: -22, w: 36, h: 44 },
  },
];

export const PARTS_BY_TYPE: Record<PartType, PartDefinition> = PARTS_CATALOG.reduce(
  (acc, def) => {
    acc[def.type] = def;
    return acc;
  },
  {} as Record<PartType, PartDefinition>
);

export const PART_CATEGORIES: PartDefinition['category'][] = [
  'Sources & Ground',
  'Passives',
  'Switches',
  'Semiconductors',
  'Digital & Logic',
  'Electromechanical',
  'Microcontrollers',
  'Instruments',
];

export function getDefaultProps(type: PartType): Record<string, number | boolean | string> {
  const def = PARTS_BY_TYPE[type];
  const out: Record<string, number | boolean | string> = {};
  for (const p of def.props) {
    out[p.key] = p.defaultValue;
  }
  return out;
}
