import { MCS51_PROGRAMS, RV32I_PROGRAMS } from '../cpu/mcuPrograms';
import type { CircuitSchematic } from './types';

export interface ExampleCircuitMeta {
  id: string;
  name: string;
  description: string;
  create: () => CircuitSchematic;
}

/**
 * Clean starter schematic: 5 V DC Battery + SPST Switch + 330 Ohm Resistor + Red LED + Voltmeter + Ground.
 */
export function createStarterCircuit(): CircuitSchematic {
  return {
    schemaVersion: 1,
    name: 'LED Current Limiting Circuit',
    studentName: '',
    components: [
      {
        id: 'c_v1',
        type: 'battery',
        ref: 'V1',
        x: 160,
        y: 220,
        rotation: 0,
        props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: 160,
        y: 320,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_sw1',
        type: 'spst_switch',
        ref: 'SW1',
        x: 240,
        y: 140,
        rotation: 0,
        props: { closed: true, maxCurrent: 2 },
      },
      {
        id: 'c_r1',
        type: 'resistor',
        ref: 'R1',
        x: 360,
        y: 140,
        rotation: 0,
        props: { resistance: 330, powerRating: 0.25 },
      },
      {
        id: 'c_d1',
        type: 'led',
        ref: 'D1',
        x: 480,
        y: 220,
        rotation: 90,
        props: { color: 'red', maxCurrent: 0.03 },
      },
      {
        id: 'c_vm1',
        type: 'voltmeter',
        ref: 'VM1',
        x: 580,
        y: 220,
        rotation: 90,
        props: { maxVoltage: 300 },
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [
          { x: 160, y: 190 },
          { x: 160, y: 140 },
          { x: 210, y: 140 },
        ],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_sw1', pinId: 'a' },
      },
      {
        id: 'w_2',
        points: [
          { x: 270, y: 140 },
          { x: 320, y: 140 },
        ],
        from: { componentId: 'c_sw1', pinId: 'b' },
        to: { componentId: 'c_r1', pinId: 'a' },
      },
      {
        id: 'w_3',
        points: [
          { x: 400, y: 140 },
          { x: 480, y: 140 },
          { x: 480, y: 190 },
        ],
        from: { componentId: 'c_r1', pinId: 'b' },
        to: { componentId: 'c_d1', pinId: 'anode' },
      },
      {
        id: 'w_4',
        points: [
          { x: 480, y: 250 },
          { x: 480, y: 290 },
          { x: 160, y: 290 },
        ],
        from: { componentId: 'c_d1', pinId: 'cathode' },
        to: { componentId: 'c_v1', pinId: 'neg' },
      },
      {
        id: 'w_5',
        points: [
          { x: 160, y: 250 },
          { x: 160, y: 300 },
        ],
        from: { componentId: 'c_v1', pinId: 'neg' },
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
      {
        id: 'w_6',
        points: [
          { x: 580, y: 180 },
          { x: 580, y: 140 },
          { x: 480, y: 140 },
        ],
        from: { componentId: 'c_vm1', pinId: 'pos' },
      },
      {
        id: 'w_7',
        points: [
          { x: 580, y: 260 },
          { x: 580, y: 290 },
          { x: 480, y: 290 },
        ],
        from: { componentId: 'c_vm1', pinId: 'neg' },
      },
    ],
  };
}

export function createTransistorSwitchExample(): CircuitSchematic {
  return {
    schemaVersion: 1,
    name: 'Transistor Switch (NPN)',
    studentName: '',
    components: [
      {
        id: 'c_v1',
        type: 'battery',
        ref: 'V1',
        x: 140,
        y: 260,
        rotation: 0,
        props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: 140,
        y: 350,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_sw1',
        type: 'spst_switch',
        ref: 'SW1',
        x: 220,
        y: 260,
        rotation: 0,
        props: { closed: true, maxCurrent: 2 },
      },
      {
        id: 'c_rb',
        type: 'resistor',
        ref: 'R1',
        x: 300,
        y: 260,
        rotation: 0,
        props: { resistance: 10000, powerRating: 0.25 },
      },
      {
        id: 'c_rc',
        type: 'resistor',
        ref: 'R2',
        x: 320,
        y: 120,
        rotation: 0,
        props: { resistance: 220, powerRating: 0.25 },
      },
      {
        id: 'c_d1',
        type: 'led',
        ref: 'D1',
        x: 420,
        y: 180,
        rotation: 90,
        props: { color: 'green', maxCurrent: 0.03 },
      },
      {
        id: 'c_q1',
        type: 'npn_bjt',
        ref: 'Q1',
        x: 400,
        y: 260,
        rotation: 0,
        props: { beta: 100, maxCurrent: 0.5, maxVoltage: 40, maxPower: 0.625 },
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [
          { x: 140, y: 230 },
          { x: 140, y: 120 },
          { x: 280, y: 120 },
        ],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_rc', pinId: 'a' },
      },
      {
        id: 'w_2',
        points: [
          { x: 140, y: 230 },
          { x: 160, y: 230 },
          { x: 160, y: 260 },
          { x: 190, y: 260 },
        ],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_sw1', pinId: 'a' },
      },
      {
        id: 'w_3',
        points: [
          { x: 250, y: 260 },
          { x: 260, y: 260 },
        ],
        from: { componentId: 'c_sw1', pinId: 'b' },
        to: { componentId: 'c_rb', pinId: 'a' },
      },
      {
        id: 'w_4',
        points: [
          { x: 340, y: 260 },
          { x: 370, y: 260 },
        ],
        from: { componentId: 'c_rb', pinId: 'b' },
        to: { componentId: 'c_q1', pinId: 'base' },
      },
      {
        id: 'w_5',
        points: [
          { x: 360, y: 120 },
          { x: 420, y: 120 },
          { x: 420, y: 150 },
        ],
        from: { componentId: 'c_rc', pinId: 'b' },
        to: { componentId: 'c_d1', pinId: 'anode' },
      },
      {
        id: 'w_6',
        points: [
          { x: 420, y: 210 },
          { x: 420, y: 230 },
        ],
        from: { componentId: 'c_d1', pinId: 'cathode' },
        to: { componentId: 'c_q1', pinId: 'collector' },
      },
      {
        id: 'w_7',
        points: [
          { x: 420, y: 290 },
          { x: 420, y: 310 },
          { x: 140, y: 310 },
        ],
        from: { componentId: 'c_q1', pinId: 'emitter' },
      },
      {
        id: 'w_8',
        points: [
          { x: 140, y: 290 },
          { x: 140, y: 330 },
        ],
        from: { componentId: 'c_v1', pinId: 'neg' },
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
    ],
  };
}

export function createRcFilterExample(): CircuitSchematic {
  return {
    schemaVersion: 1,
    name: 'RC Low-Pass Filter',
    studentName: '',
    components: [
      {
        id: 'c_fg1',
        type: 'function_gen',
        ref: 'FG1',
        x: 140,
        y: 200,
        rotation: 0,
        props: {
          waveform: 'square',
          frequency: 500,
          amplitude: 2.5,
          offset: 2.5,
          dutyCycle: 50,
          outputImpedance: 50,
          enabled: true,
        },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: 180,
        y: 290,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_r1',
        type: 'resistor',
        ref: 'R1',
        x: 280,
        y: 190,
        rotation: 0,
        props: { resistance: 1000, powerRating: 0.25 },
      },
      {
        id: 'c_c1',
        type: 'capacitor',
        ref: 'C1',
        x: 400,
        y: 220,
        rotation: 90,
        props: { capacitance: 1e-6, esr: 0.05, kind: 'ceramic', maxVoltage: 50, initialVoltage: 0 },
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [
          { x: 180, y: 190 },
          { x: 240, y: 190 },
        ],
        from: { componentId: 'c_fg1', pinId: 'pos' },
        to: { componentId: 'c_r1', pinId: 'a' },
        probeChannel: 1,
      },
      {
        id: 'w_2',
        points: [
          { x: 320, y: 190 },
          { x: 400, y: 190 },
        ],
        from: { componentId: 'c_r1', pinId: 'b' },
        to: { componentId: 'c_c1', pinId: 'a' },
        probeChannel: 2,
      },
      {
        id: 'w_3',
        points: [
          { x: 400, y: 250 },
          { x: 400, y: 260 },
          { x: 180, y: 260 },
        ],
        from: { componentId: 'c_c1', pinId: 'b' },
      },
      {
        id: 'w_4',
        points: [
          { x: 180, y: 210 },
          { x: 180, y: 270 },
        ],
        from: { componentId: 'c_fg1', pinId: 'neg' },
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
    ],
  };
}

export function createHalfWaveRectifierExample(): CircuitSchematic {
  return {
    schemaVersion: 1,
    name: 'Half-Wave Rectifier',
    studentName: '',
    components: [
      {
        id: 'c_fg1',
        type: 'function_gen',
        ref: 'FG1',
        x: 140,
        y: 200,
        rotation: 0,
        props: {
          waveform: 'sine',
          frequency: 500,
          amplitude: 5,
          offset: 0,
          dutyCycle: 50,
          outputImpedance: 0.5,
          enabled: true,
        },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: 180,
        y: 300,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_d1',
        type: 'rectifier_diode',
        ref: 'D1',
        x: 260,
        y: 190,
        rotation: 0,
        props: { maxCurrent: 1, maxReverseVoltage: 400 },
      },
      {
        id: 'c_r1',
        type: 'resistor',
        ref: 'R1',
        x: 380,
        y: 230,
        rotation: 90,
        props: { resistance: 1000, powerRating: 0.25 },
      },
      {
        id: 'c_c1',
        type: 'capacitor',
        ref: 'C1',
        x: 480,
        y: 230,
        rotation: 90,
        props: { capacitance: 4.7e-6, esr: 0.1, kind: 'electrolytic', maxVoltage: 50, initialVoltage: 0 },
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [
          { x: 180, y: 190 },
          { x: 230, y: 190 },
        ],
        from: { componentId: 'c_fg1', pinId: 'pos' },
        to: { componentId: 'c_d1', pinId: 'anode' },
        probeChannel: 1,
      },
      {
        id: 'w_2',
        points: [
          { x: 290, y: 190 },
          { x: 380, y: 190 },
        ],
        from: { componentId: 'c_d1', pinId: 'cathode' },
        to: { componentId: 'c_r1', pinId: 'a' },
        probeChannel: 2,
      },
      {
        id: 'w_3',
        points: [
          { x: 380, y: 190 },
          { x: 480, y: 190 },
        ],
        from: { componentId: 'c_r1', pinId: 'a' },
        to: { componentId: 'c_c1', pinId: 'a' },
      },
      {
        id: 'w_4',
        points: [
          { x: 480, y: 260 },
          { x: 480, y: 270 },
          { x: 380, y: 270 },
          { x: 180, y: 270 },
        ],
        from: { componentId: 'c_c1', pinId: 'b' },
      },
      {
        id: 'w_5',
        points: [
          { x: 180, y: 210 },
          { x: 180, y: 280 },
        ],
        from: { componentId: 'c_fg1', pinId: 'neg' },
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
    ],
  };
}

export function createRelayDriverExample(): CircuitSchematic {
  return {
    schemaVersion: 1,
    name: 'Relay Motor Driver',
    studentName: '',
    components: [
      {
        id: 'c_v1',
        type: 'battery',
        ref: 'V1',
        x: 120,
        y: 220,
        rotation: 0,
        props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: 120,
        y: 320,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_sw1',
        type: 'spst_switch',
        ref: 'SW1',
        x: 200,
        y: 190,
        rotation: 0,
        props: { closed: true, maxCurrent: 2 },
      },
      {
        id: 'c_d1',
        type: 'rectifier_diode',
        ref: 'D1',
        x: 260,
        y: 210,
        rotation: 270,
        props: { maxCurrent: 1, maxReverseVoltage: 400 },
      },
      {
        id: 'c_k1',
        type: 'relay',
        ref: 'K1',
        x: 340,
        y: 210,
        rotation: 0,
        props: {
          coilResistance: 120,
          pullInVoltage: 3.5,
          dropOutVoltage: 1.2,
          maxVoltage: 12,
          maxCurrent: 5,
        },
      },
      {
        id: 'c_mot1',
        type: 'dc_motor',
        ref: 'MOT1',
        x: 450,
        y: 140,
        rotation: 0,
        props: {
          nominalVoltage: 6,
          armatureResistance: 4,
          armatureInductance: 2e-3,
          ke: 0.015,
          loadTorque: 0,
          maxCurrent: 2,
        },
      },
      {
        id: 'c_v2',
        type: 'battery',
        ref: 'V2',
        x: 520,
        y: 250,
        rotation: 0,
        props: { voltage: 6, internalResistance: 0.1, maxCurrent: 3 },
      },
      {
        id: 'c_gnd2',
        type: 'ground',
        ref: 'GND2',
        x: 520,
        y: 340,
        rotation: 0,
        props: {},
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [
          { x: 120, y: 190 },
          { x: 170, y: 190 },
        ],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_sw1', pinId: 'a' },
      },
      {
        id: 'w_2',
        points: [
          { x: 230, y: 190 },
          { x: 300, y: 190 },
        ],
        from: { componentId: 'c_sw1', pinId: 'b' },
        to: { componentId: 'c_k1', pinId: 'coil_a' },
        probeChannel: 1,
      },
      {
        id: 'w_3',
        points: [
          { x: 260, y: 180 },
          { x: 260, y: 190 },
        ],
        from: { componentId: 'c_d1', pinId: 'cathode' },
      },
      {
        id: 'w_4',
        points: [
          { x: 300, y: 230 },
          { x: 300, y: 280 },
          { x: 120, y: 280 },
        ],
        from: { componentId: 'c_k1', pinId: 'coil_b' },
      },
      {
        id: 'w_5',
        points: [
          { x: 260, y: 240 },
          { x: 260, y: 280 },
        ],
        from: { componentId: 'c_d1', pinId: 'anode' },
      },
      {
        id: 'w_6',
        points: [
          { x: 120, y: 250 },
          { x: 120, y: 300 },
        ],
        from: { componentId: 'c_v1', pinId: 'neg' },
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
      {
        id: 'w_7',
        points: [
          { x: 520, y: 220 },
          { x: 420, y: 220 },
          { x: 420, y: 210 },
          { x: 380, y: 210 },
        ],
        from: { componentId: 'c_v2', pinId: 'pos' },
        to: { componentId: 'c_k1', pinId: 'com' },
      },
      {
        id: 'w_8',
        points: [
          { x: 380, y: 190 },
          { x: 380, y: 140 },
          { x: 410, y: 140 },
        ],
        from: { componentId: 'c_k1', pinId: 'no' },
        to: { componentId: 'c_mot1', pinId: 'pos' },
        probeChannel: 2,
      },
      {
        id: 'w_9',
        points: [
          { x: 490, y: 140 },
          { x: 550, y: 140 },
          { x: 550, y: 290 },
          { x: 520, y: 290 },
        ],
        from: { componentId: 'c_mot1', pinId: 'neg' },
      },
      {
        id: 'w_10',
        points: [
          { x: 520, y: 280 },
          { x: 520, y: 320 },
        ],
        from: { componentId: 'c_v2', pinId: 'neg' },
        to: { componentId: 'c_gnd2', pinId: 'gnd' },
      },
    ],
  };
}

function buildMcuExampleCircuit(opts: {
  arch: 'rv32i' | 'mcs51';
  presetIndex: number;
  name: string;
  mode: 'blink' | 'button' | 'pwm_fade' | 'adc_pwm';
  clockHz: string;
}): CircuitSchematic {
  const presets = opts.arch === 'rv32i' ? RV32I_PROGRAMS : MCS51_PROGRAMS;
  const program = presets[opts.presetIndex].source;
  const mcuType = opts.arch === 'rv32i' ? 'rv32i_mcu' : 'mcs51_mcu';

  if (opts.mode === 'blink') {
    return {
      schemaVersion: 1,
      name: opts.name,
      studentName: '',
      components: [
        { id: 'c_v1', type: 'battery', ref: 'V1', x: 120, y: 220, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'c_gnd1', type: 'ground', ref: 'GND1', x: 120, y: 320, rotation: 0, props: {} },
        {
          id: 'c_u1',
          type: mcuType,
          ref: 'U1',
          x: 280,
          y: 240,
          rotation: 0,
          props: { clockHz: opts.clockHz, vBrownOut: 2.7, maxVoltage: 6.0, maxPinCurrent: 0.025, pinResistance: 100, program },
        },
        { id: 'c_r1', type: 'resistor', ref: 'R1', x: 420, y: 170, rotation: 0, props: { resistance: 330, powerRating: 0.25 } },
        { id: 'c_d1', type: 'led', ref: 'D1', x: 520, y: 210, rotation: 90, props: { color: 'red', maxCurrent: 0.03 } },
      ],
      wires: [
        { id: 'w_1', points: [{ x: 120, y: 190 }, { x: 220, y: 190 }], from: { componentId: 'c_v1', pinId: 'pos' }, to: { componentId: 'c_u1', pinId: 'vcc' } },
        { id: 'w_2', points: [{ x: 220, y: 210 }, { x: 180, y: 210 }, { x: 180, y: 280 }, { x: 120, y: 280 }], from: { componentId: 'c_u1', pinId: 'gnd' } },
        { id: 'w_3', points: [{ x: 120, y: 250 }, { x: 120, y: 300 }], from: { componentId: 'c_v1', pinId: 'neg' }, to: { componentId: 'c_gnd1', pinId: 'gnd' } },
        { id: 'w_4', points: [{ x: 340, y: 170 }, { x: 380, y: 170 }], from: { componentId: 'c_u1', pinId: 'p0' }, to: { componentId: 'c_r1', pinId: 'a' }, probeChannel: 1 },
        { id: 'w_5', points: [{ x: 460, y: 170 }, { x: 520, y: 170 }, { x: 520, y: 180 }], from: { componentId: 'c_r1', pinId: 'b' }, to: { componentId: 'c_d1', pinId: 'anode' } },
        { id: 'w_6', points: [{ x: 520, y: 240 }, { x: 520, y: 280 }, { x: 180, y: 280 }], from: { componentId: 'c_d1', pinId: 'cathode' } },
      ],
    };
  }

  if (opts.mode === 'button') {
    return {
      schemaVersion: 1,
      name: opts.name,
      studentName: '',
      components: [
        { id: 'c_v1', type: 'battery', ref: 'V1', x: 120, y: 220, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'c_gnd1', type: 'ground', ref: 'GND1', x: 120, y: 320, rotation: 0, props: {} },
        {
          id: 'c_u1',
          type: mcuType,
          ref: 'U1',
          x: 280,
          y: 240,
          rotation: 0,
          props: { clockHz: opts.clockHz, vBrownOut: 2.7, maxVoltage: 6.0, maxPinCurrent: 0.025, pinResistance: 100, program },
        },
        { id: 'c_pb1', type: 'push_button', ref: 'PB1', x: 400, y: 120, rotation: 0, props: { closed: false, maxCurrent: 1 } },
        { id: 'c_r2', type: 'resistor', ref: 'R2', x: 430, y: 230, rotation: 90, props: { resistance: 10000, powerRating: 0.25 } },
        { id: 'c_r1', type: 'resistor', ref: 'R1', x: 520, y: 170, rotation: 0, props: { resistance: 330, powerRating: 0.25 } },
        { id: 'c_d1', type: 'led', ref: 'D1', x: 600, y: 220, rotation: 90, props: { color: 'green', maxCurrent: 0.03 } },
      ],
      wires: [
        { id: 'w_1', points: [{ x: 120, y: 190 }, { x: 220, y: 190 }], from: { componentId: 'c_v1', pinId: 'pos' }, to: { componentId: 'c_u1', pinId: 'vcc' } },
        { id: 'w_2', points: [{ x: 220, y: 190 }, { x: 220, y: 120 }, { x: 370, y: 120 }], from: { componentId: 'c_u1', pinId: 'vcc' }, to: { componentId: 'c_pb1', pinId: 'a' } },
        { id: 'w_3', points: [{ x: 430, y: 120 }, { x: 430, y: 140 }, { x: 360, y: 140 }, { x: 360, y: 190 }, { x: 340, y: 190 }], from: { componentId: 'c_pb1', pinId: 'b' }, to: { componentId: 'c_u1', pinId: 'p1' }, probeChannel: 2 },
        { id: 'w_4', points: [{ x: 430, y: 140 }, { x: 430, y: 190 }], to: { componentId: 'c_r2', pinId: 'a' } },
        { id: 'w_5', points: [{ x: 430, y: 270 }, { x: 430, y: 290 }, { x: 120, y: 290 }], from: { componentId: 'c_r2', pinId: 'b' } },
        { id: 'w_6', points: [{ x: 220, y: 210 }, { x: 180, y: 210 }, { x: 180, y: 290 }], from: { componentId: 'c_u1', pinId: 'gnd' } },
        { id: 'w_7', points: [{ x: 120, y: 250 }, { x: 120, y: 300 }], from: { componentId: 'c_v1', pinId: 'neg' }, to: { componentId: 'c_gnd1', pinId: 'gnd' } },
        { id: 'w_8', points: [{ x: 340, y: 170 }, { x: 480, y: 170 }], from: { componentId: 'c_u1', pinId: 'p0' }, to: { componentId: 'c_r1', pinId: 'a' }, probeChannel: 1 },
        { id: 'w_9', points: [{ x: 560, y: 170 }, { x: 600, y: 170 }, { x: 600, y: 190 }], from: { componentId: 'c_r1', pinId: 'b' }, to: { componentId: 'c_d1', pinId: 'anode' } },
        { id: 'w_10', points: [{ x: 600, y: 250 }, { x: 600, y: 290 }, { x: 430, y: 290 }], from: { componentId: 'c_d1', pinId: 'cathode' } },
      ],
    };
  }

  if (opts.mode === 'pwm_fade') {
    return {
      schemaVersion: 1,
      name: opts.name,
      studentName: '',
      components: [
        { id: 'c_v1', type: 'battery', ref: 'V1', x: 120, y: 220, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
        { id: 'c_gnd1', type: 'ground', ref: 'GND1', x: 120, y: 320, rotation: 0, props: {} },
        {
          id: 'c_u1',
          type: mcuType,
          ref: 'U1',
          x: 280,
          y: 240,
          rotation: 0,
          props: { clockHz: opts.clockHz, vBrownOut: 2.7, maxVoltage: 6.0, maxPinCurrent: 0.025, pinResistance: 100, program },
        },
        { id: 'c_r1', type: 'resistor', ref: 'R1', x: 420, y: 210, rotation: 0, props: { resistance: 330, powerRating: 0.25 } },
        { id: 'c_d1', type: 'led', ref: 'D1', x: 520, y: 250, rotation: 90, props: { color: 'blue', maxCurrent: 0.03 } },
      ],
      wires: [
        { id: 'w_1', points: [{ x: 120, y: 190 }, { x: 220, y: 190 }], from: { componentId: 'c_v1', pinId: 'pos' }, to: { componentId: 'c_u1', pinId: 'vcc' } },
        { id: 'w_2', points: [{ x: 220, y: 210 }, { x: 180, y: 210 }, { x: 180, y: 290 }, { x: 120, y: 290 }], from: { componentId: 'c_u1', pinId: 'gnd' } },
        { id: 'w_3', points: [{ x: 120, y: 250 }, { x: 120, y: 300 }], from: { componentId: 'c_v1', pinId: 'neg' }, to: { componentId: 'c_gnd1', pinId: 'gnd' } },
        { id: 'w_4', points: [{ x: 340, y: 210 }, { x: 380, y: 210 }], from: { componentId: 'c_u1', pinId: 'p2' }, to: { componentId: 'c_r1', pinId: 'a' }, probeChannel: 1 },
        { id: 'w_5', points: [{ x: 460, y: 210 }, { x: 520, y: 210 }, { x: 520, y: 220 }], from: { componentId: 'c_r1', pinId: 'b' }, to: { componentId: 'c_d1', pinId: 'anode' } },
        { id: 'w_6', points: [{ x: 520, y: 280 }, { x: 520, y: 290 }, { x: 180, y: 290 }], from: { componentId: 'c_d1', pinId: 'cathode' } },
      ],
    };
  }

  // adc_pwm mode
  return {
    schemaVersion: 1,
    name: opts.name,
    studentName: '',
    components: [
      { id: 'c_v1', type: 'battery', ref: 'V1', x: 80, y: 220, rotation: 0, props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 } },
      { id: 'c_gnd1', type: 'ground', ref: 'GND1', x: 80, y: 330, rotation: 0, props: {} },
      { id: 'c_rv1', type: 'potentiometer', ref: 'RV1', x: 160, y: 220, rotation: 90, props: { resistance: 10000, wiper: 60, powerRating: 0.25 } },
      {
        id: 'c_u1',
        type: mcuType,
        ref: 'U1',
        x: 300,
        y: 240,
        rotation: 0,
        props: { clockHz: opts.clockHz, vBrownOut: 2.7, maxVoltage: 6.0, maxPinCurrent: 0.025, pinResistance: 100, program },
      },
      { id: 'c_r1', type: 'resistor', ref: 'R1', x: 440, y: 210, rotation: 0, props: { resistance: 330, powerRating: 0.25 } },
      { id: 'c_d1', type: 'led', ref: 'D1', x: 540, y: 250, rotation: 90, props: { color: 'yellow', maxCurrent: 0.03 } },
    ],
    wires: [
      { id: 'w_1', points: [{ x: 80, y: 190 }, { x: 160, y: 190 }, { x: 160, y: 180 }], from: { componentId: 'c_v1', pinId: 'pos' }, to: { componentId: 'c_rv1', pinId: 'a' } },
      { id: 'w_2', points: [{ x: 160, y: 190 }, { x: 240, y: 190 }], to: { componentId: 'c_u1', pinId: 'vcc' } },
      { id: 'w_3', points: [{ x: 160, y: 260 }, { x: 160, y: 300 }, { x: 80, y: 300 }], from: { componentId: 'c_rv1', pinId: 'b' } },
      { id: 'w_4', points: [{ x: 240, y: 210 }, { x: 210, y: 210 }, { x: 210, y: 300 }, { x: 160, y: 300 }], from: { componentId: 'c_u1', pinId: 'gnd' } },
      { id: 'w_5', points: [{ x: 80, y: 250 }, { x: 80, y: 310 }], from: { componentId: 'c_v1', pinId: 'neg' }, to: { componentId: 'c_gnd1', pinId: 'gnd' } },
      { id: 'w_6', points: [{ x: 190, y: 220 }, { x: 200, y: 220 }, { x: 200, y: 230 }, { x: 240, y: 230 }], from: { componentId: 'c_rv1', pinId: 'wiper' }, to: { componentId: 'c_u1', pinId: 'a0' }, probeChannel: 2 },
      { id: 'w_7', points: [{ x: 360, y: 210 }, { x: 400, y: 210 }], from: { componentId: 'c_u1', pinId: 'p2' }, to: { componentId: 'c_r1', pinId: 'a' }, probeChannel: 1 },
      { id: 'w_8', points: [{ x: 480, y: 210 }, { x: 540, y: 210 }, { x: 540, y: 220 }], from: { componentId: 'c_r1', pinId: 'b' }, to: { componentId: 'c_d1', pinId: 'anode' } },
      { id: 'w_9', points: [{ x: 540, y: 280 }, { x: 540, y: 300 }, { x: 210, y: 300 }], from: { componentId: 'c_d1', pinId: 'cathode' } },
    ],
  };
}

/**
 * EXPERIMENT 1: Button Controls LED (ON/OFF)
 * Simple circuit: Battery + Switch + Resistor + LED + Ground
 * No microcontroller, no programming required
 */
export function createExp1ButtonLedCircuit(): CircuitSchematic {
  const commonGnd = 300; // Common GND node x-coordinate
  return {
    schemaVersion: 1,
    name: 'Exp 1: Button Controls LED',
    studentName: '',
    components: [
      {
        id: 'c_v1',
        type: 'battery',
        ref: 'V1',
        x: 100,
        y: 200,
        rotation: 0,
        props: { voltage: 5, internalResistance: 0.1, maxCurrent: 2 },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: commonGnd,
        y: 300,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_sw1',
        type: 'spst_switch',
        ref: 'SW1',
        x: 200,
        y: 100,
        rotation: 0,
        props: { closed: false, maxCurrent: 2 },
      },
      {
        id: 'c_r1',
        type: 'resistor',
        ref: 'R1',
        x: 300,
        y: 100,
        rotation: 0,
        props: { resistance: 330, powerRating: 0.25 },
      },
      {
        id: 'c_d1',
        type: 'led',
        ref: 'D1',
        x: 400,
        y: 100,
        rotation: 0,
        props: { color: 'red', maxCurrent: 0.03 },
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [{ x: 100, y: 170 }, { x: 100, y: 100 }, { x: 170, y: 100 }],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_sw1', pinId: 'a' },
      },
      {
        id: 'w_2',
        points: [{ x: 230, y: 100 }, { x: 270, y: 100 }],
        from: { componentId: 'c_sw1', pinId: 'b' },
        to: { componentId: 'c_r1', pinId: 'a' },
      },
      {
        id: 'w_3',
        points: [{ x: 330, y: 100 }, { x: 370, y: 100 }],
        from: { componentId: 'c_r1', pinId: 'b' },
        to: { componentId: 'c_d1', pinId: 'anode' },
      },
      {
        id: 'w_4',
        points: [{ x: 430, y: 100 }, { x: 450, y: 100 }, { x: 450, y: 280 }, { x: commonGnd, y: 280 }],
        from: { componentId: 'c_d1', pinId: 'cathode' },
      },
      {
        id: 'w_5',
        points: [{ x: 100, y: 230 }, { x: 100, y: 280 }, { x: commonGnd, y: 280 }],
        from: { componentId: 'c_v1', pinId: 'neg' },
      },
      {
        id: 'w_6',
        points: [{ x: commonGnd, y: 280 }, { x: commonGnd, y: 285 }],
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
    ],
  };
}

/**
 * EXPERIMENT 2: LED Blink with Timer Control
 * Requires: RV32I Microcontroller
 * Student writes assembly code to blink LED via timer loop
 * Code editor starts EMPTY - no pre-filled program
 */
export function createExp2BlinkCircuit(): CircuitSchematic {
  return buildMcuExampleCircuit({
    arch: 'rv32i',
    presetIndex: 0,
    name: 'Exp 2: LED Blink with Timer',
    mode: 'blink',
    clockHz: '1000000',
  });
}

/**
 * EXPERIMENT 3: Motor Speed Control with PWM
 * Requires: RV32I Microcontroller + Motor Driver
 * Student writes code to read potentiometer (ADC) and control motor speed (PWM)
 * Code editor starts EMPTY - no pre-filled program
 */
export function createExp3MotorPwmCircuit(): CircuitSchematic {
  const commonGnd = 300;
  return {
    schemaVersion: 1,
    name: 'Exp 3: Motor Speed Control with PWM',
    studentName: '',
    components: [
      {
        id: 'c_v1',
        type: 'battery',
        ref: 'V1',
        x: 80,
        y: 200,
        rotation: 0,
        props: { voltage: 9, internalResistance: 0.1, maxCurrent: 2 },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: commonGnd,
        y: 300,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_rv1',
        type: 'potentiometer',
        ref: 'RV1',
        x: 160,
        y: 150,
        rotation: 0,
        props: { resistance: 10000, wiper: 50, powerRating: 0.25 },
      },
      {
        id: 'c_u1',
        type: 'rv32i_mcu',
        ref: 'U1',
        x: 260,
        y: 180,
        rotation: 0,
        props: {
          clockHz: '1000000',
          vBrownOut: 2.7,
          maxVoltage: 6.0,
          maxPinCurrent: 0.025,
          pinResistance: 100,
          program: ''
        },
      },
      {
        id: 'c_motor1',
        type: 'dc_motor',
        ref: 'M1',
        x: 380,
        y: 100,
        rotation: 0,
        props: { ratedVoltage: 9, maxCurrent: 1, inertia: 0.001 },
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [{ x: 80, y: 170 }, { x: 80, y: 150 }, { x: 130, y: 150 }],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_rv1', pinId: 'a' },
      },
      {
        id: 'w_2',
        points: [{ x: 80, y: 170 }, { x: 230, y: 170 }],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_u1', pinId: 'vcc' },
      },
      {
        id: 'w_3',
        points: [{ x: 190, y: 150 }, { x: 210, y: 150 }, { x: 210, y: 160 }, { x: 230, y: 160 }],
        from: { componentId: 'c_rv1', pinId: 'wiper' },
        to: { componentId: 'c_u1', pinId: 'a0' },
        probeChannel: 2,
      },
      {
        id: 'w_4',
        points: [{ x: 160, y: 180 }, { x: 160, y: 240 }, { x: commonGnd, y: 240 }],
        from: { componentId: 'c_rv1', pinId: 'b' },
      },
      {
        id: 'w_5',
        points: [{ x: 290, y: 170 }, { x: 350, y: 100 }],
        from: { componentId: 'c_u1', pinId: 'p2' },
        to: { componentId: 'c_motor1', pinId: 'a' },
        probeChannel: 1,
      },
      {
        id: 'w_6',
        points: [{ x: 410, y: 100 }, { x: 440, y: 100 }, { x: 440, y: 240 }, { x: commonGnd, y: 240 }],
        from: { componentId: 'c_motor1', pinId: 'b' },
      },
      {
        id: 'w_7',
        points: [{ x: 80, y: 230 }, { x: 80, y: 240 }, { x: commonGnd, y: 240 }],
        from: { componentId: 'c_v1', pinId: 'neg' },
      },
      {
        id: 'w_8',
        points: [{ x: commonGnd, y: 240 }, { x: commonGnd, y: 285 }],
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
      {
        id: 'w_9',
        points: [{ x: 290, y: 190 }, { x: 310, y: 190 }, { x: 310, y: 240 }, { x: commonGnd, y: 240 }],
        from: { componentId: 'c_u1', pinId: 'gnd' },
      },
    ],
  };
}

/*
export function OLD_createExp3MotorPwmCircuit(): CircuitSchematic {
  return {
    schemaVersion: 1,
    name: 'Exp 3: Motor Speed Control with PWM',
    studentName: '',
    components: [
      {
        id: 'c_v1',
        type: 'battery',
        ref: 'V1',
        x: 80,
        y: 220,
        rotation: 0,
        props: { voltage: 9, internalResistance: 0.1, maxCurrent: 3 },
      },
      {
        id: 'c_gnd1',
        type: 'ground',
        ref: 'GND1',
        x: 80,
        y: 330,
        rotation: 0,
        props: {},
      },
      {
        id: 'c_rv1',
        type: 'potentiometer',
        ref: 'RV1',
        x: 160,
        y: 220,
        rotation: 90,
        props: { resistance: 10000, wiper: 50, powerRating: 0.25 },
      },
      {
        id: 'c_u1',
        type: 'rv32i_mcu',
        ref: 'U1',
        x: 300,
        y: 240,
        rotation: 0,
        props: {
          clockHz: '1000000',
          vBrownOut: 2.7,
          maxVoltage: 6.0,
          maxPinCurrent: 0.025,
          pinResistance: 100,
          program: '' // EMPTY - student writes code
        },
      },
      {
        id: 'c_r2',
        type: 'resistor',
        ref: 'R2',
        x: 440,
        y: 150,
        rotation: 0,
        props: { resistance: 100, powerRating: 0.5 },
      },
      {
        id: 'c_relay1',
        type: 'relay',
        ref: 'RELAY1',
        x: 520,
        y: 240,
        rotation: 0,
        props: { coilResistance: 100, maxCoilCurrent: 0.1, spdt: true },
      },
      {
        id: 'c_motor1',
        type: 'dc_motor',
        ref: 'M1',
        x: 620,
        y: 220,
        rotation: 0,
        props: { ratedVoltage: 9, maxCurrent: 1, inertia: 0.001 },
      },
      {
        id: 'c_vm1',
        type: 'voltmeter',
        ref: 'VM1',
        x: 620,
        y: 320,
        rotation: 90,
        props: { maxVoltage: 20 },
      },
    ],
    wires: [
      {
        id: 'w_1',
        points: [{ x: 80, y: 190 }, { x: 160, y: 190 }, { x: 160, y: 180 }],
        from: { componentId: 'c_v1', pinId: 'pos' },
        to: { componentId: 'c_rv1', pinId: 'a' },
      },
      {
        id: 'w_2',
        points: [{ x: 160, y: 190 }, { x: 240, y: 190 }],
        to: { componentId: 'c_u1', pinId: 'vcc' },
      },
      {
        id: 'w_3',
        points: [{ x: 160, y: 260 }, { x: 160, y: 300 }, { x: 80, y: 300 }],
        from: { componentId: 'c_rv1', pinId: 'b' },
      },
      {
        id: 'w_4',
        points: [{ x: 240, y: 210 }, { x: 210, y: 210 }, { x: 210, y: 300 }, { x: 160, y: 300 }],
        from: { componentId: 'c_u1', pinId: 'gnd' },
      },
      {
        id: 'w_5',
        points: [{ x: 80, y: 250 }, { x: 80, y: 310 }],
        from: { componentId: 'c_v1', pinId: 'neg' },
        to: { componentId: 'c_gnd1', pinId: 'gnd' },
      },
      {
        id: 'w_6',
        points: [{ x: 190, y: 220 }, { x: 200, y: 220 }, { x: 200, y: 230 }, { x: 240, y: 230 }],
        from: { componentId: 'c_rv1', pinId: 'wiper' },
        to: { componentId: 'c_u1', pinId: 'a0' },
        probeChannel: 2,
      },
      {
        id: 'w_7',
        points: [{ x: 360, y: 170 }, { x: 400, y: 170 }],
        from: { componentId: 'c_u1', pinId: 'p2' },
        to: { componentId: 'c_r2', pinId: 'a' },
        probeChannel: 1,
      },
      {
        id: 'w_8',
        points: [{ x: 480, y: 150 }, { x: 480, y: 180 }, { x: 520, y: 180 }],
        from: { componentId: 'c_r2', pinId: 'b' },
        to: { componentId: 'c_relay1', pinId: 'coil_a' },
      },
      {
        id: 'w_9',
        points: [{ x: 520, y: 300 }, { x: 520, y: 320 }, { x: 210, y: 320 }, { x: 210, y: 300 }],
        from: { componentId: 'c_relay1', pinId: 'coil_b' },
      },
      {
        id: 'w_10',
        points: [{ x: 580, y: 220 }, { x: 620, y: 220 }, { x: 620, y: 190 }],
        from: { componentId: 'c_relay1', pinId: 'com' },
        to: { componentId: 'c_motor1', pinId: 'a' },
      },
      {
        id: 'w_11',
        points: [{ x: 620, y: 250 }, { x: 620, y: 280 }],
        from: { componentId: 'c_motor1', pinId: 'b' },
      },
      {
        id: 'w_12',
        points: [{ x: 620, y: 280 }, { x: 210, y: 280 }, { x: 210, y: 300 }],
        from: { componentId: 'c_motor1', pinId: 'b' },
      },
    ],
  };
}
*/

export const EXAMPLE_CIRCUITS: ExampleCircuitMeta[] = [
  {
    id: 'led_resistor',
    name: 'LED with Resistor',
    description: '5 V supply, switch, 330 Ω current limiter, red LED & voltmeter',
    create: createStarterCircuit,
  },
  {
    id: 'transistor_switch',
    name: 'Transistor Switch',
    description: 'NPN BJT low-side driver toggling green LED across CUTOFF & SATURATION',
    create: createTransistorSwitchExample,
  },
  {
    id: 'rc_filter',
    name: 'RC Low-Pass Filter',
    description: '500 Hz square wave through 1 kΩ + 1 µF filter with CH1/CH2 scope probes',
    create: createRcFilterExample,
  },
  {
    id: 'half_wave_rectifier',
    name: 'Half-Wave Rectifier',
    description: '500 Hz 5 V AC sine rectified by 1N4007 into 1 kΩ || 4.7 µF load',
    create: createHalfWaveRectifierExample,
  },
  {
    id: 'relay_driver',
    name: 'Relay Driver',
    description: '5 V switched relay coil with flyback diode driving 6 V DC motor',
    create: createRelayDriverExample,
  },
  {
    id: 'rv32i_blink',
    name: 'RV32I: Blink LED',
    description: 'RISC-V RV32I blinks LED on P0 through 330 Ω resistor with UART beat log',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'rv32i',
        presetIndex: 0,
        name: 'RV32I Blink LED',
        mode: 'blink',
        clockHz: '10000',
      }),
  },
  {
    id: 'rv32i_button',
    name: 'RV32I: Push Button -> LED',
    description: 'RISC-V reads push button + 10 kΩ pull-down on P1 to drive LED on P0',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'rv32i',
        presetIndex: 1,
        name: 'RV32I Push Button -> LED',
        mode: 'button',
        clockHz: '10000',
      }),
  },
  {
    id: 'rv32i_pwm_fade',
    name: 'RV32I: PWM Fade',
    description: 'RISC-V hardware PWM0 sweeps LED brightness up & down on P2',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'rv32i',
        presetIndex: 2,
        name: 'RV32I PWM LED Fade',
        mode: 'pwm_fade',
        clockHz: '100000',
      }),
  },
  {
    id: 'rv32i_adc_pwm',
    name: 'RV32I: Potentiometer ADC -> PWM',
    description: 'Potentiometer divider on ADC0 controls RISC-V PWM0 duty on P2',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'rv32i',
        presetIndex: 3,
        name: 'RV32I ADC -> PWM Dimmer',
        mode: 'adc_pwm',
        clockHz: '100000',
      }),
  },
  {
    id: 'mcs51_blink',
    name: '8051: Blink LED',
    description: 'CISC 8051 blinks LED on P1.0 via CPL instruction with UART output',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'mcs51',
        presetIndex: 0,
        name: '8051 Blink LED',
        mode: 'blink',
        clockHz: '10000',
      }),
  },
  {
    id: 'mcs51_button',
    name: '8051: Push Button -> LED',
    description: '8051 samples push button on P1.1 via JB instruction to light LED on P1.0',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'mcs51',
        presetIndex: 1,
        name: '8051 Push Button -> LED',
        mode: 'button',
        clockHz: '10000',
      }),
  },
  {
    id: 'mcs51_pwm_fade',
    name: '8051: PWM Fade',
    description: '8051 hardware PWM0 fades LED brightness up & down on P1.2 (P2)',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'mcs51',
        presetIndex: 2,
        name: '8051 PWM LED Fade',
        mode: 'pwm_fade',
        clockHz: '100000',
      }),
  },
  {
    id: 'mcs51_adc_pwm',
    name: '8051: Potentiometer ADC -> PWM',
    description: 'Potentiometer voltage on ADC0 drives 8051 ADCH -> PWM0 duty on P1.2',
    create: () =>
      buildMcuExampleCircuit({
        arch: 'mcs51',
        presetIndex: 3,
        name: '8051 ADC -> PWM Dimmer',
        mode: 'adc_pwm',
        clockHz: '100000',
      }),
  },
];

export function createBlankCircuit(): CircuitSchematic {
  return {
    schemaVersion: 1,
    name: 'Untitled Circuit',
    studentName: '',
    components: [],
    wires: [],
  };
}
