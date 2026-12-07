import type { PartType } from '../solver/types';
import type { PartDoc } from './types';

/**
 * Part documentation registry - typed as Record<PartType, PartDoc> to enforce
 * compile-time completeness. TypeScript will error if any PartType is missing.
 *
 * To add documentation for a part:
 * 1. Add the part's id as a key below
 * 2. Fill in the PartDoc fields (description, pins, wiringInstructions, etc.)
 * 3. Run `npm run lint` - TypeScript will catch missing parts at compile time
 */
export const PARTS_DOCS: Record<PartType, PartDoc> = {
  // Sources & Ground
  ground: {
    description: 'The 0 V reference node required for all circuit simulations.',
    summary: 'Ground - voltage reference',
    realWorldExample: 'The negative terminal of a battery or the return path in a power supply.',
    pinExplanations: { gnd: 'The ground node. Connect any part of your circuit to this pin.' },
  },

  battery: {
    description: 'A DC voltage source with configurable internal series resistance and maximum current rating.',
    summary: 'DC Battery - voltage source',
    realWorldExample: 'A 5V rechargeable battery pack used to power a circuit.',
    pinExplanations: {
      pos: 'Positive terminal (+). Higher voltage.',
      neg: 'Negative terminal (−). Lower voltage (closer to Ground).',
    },
  },

  bench_supply: {
    description:
      'A regulated DC power supply with separate Constant-Voltage (CV) and Constant-Current (CC) limiting. Commonly found in electronics labs.',
    summary: 'Bench Power Supply - regulated source',
    realWorldExample: 'A laboratory power supply set to 12 V with 1 A current limit.',
    pinExplanations: {
      pos: 'Output positive terminal.',
      neg: 'Output negative terminal (typically connected to Ground).',
    },
  },

  function_gen: {
    description: 'A time-varying signal source that generates sine, square, or triangle waves with configurable frequency, amplitude, and DC offset.',
    summary: 'Function Generator - waveform source',
    realWorldExample: 'A function generator used in the lab to test circuits with AC signals.',
    pinExplanations: {
      pos: 'Signal output positive.',
      neg: 'Signal output negative (ground reference).',
    },
  },

  // Passives
  resistor: {
    description: 'A linear ohmic resistor following Ohms Law (V = I × R). Dissipates power as heat.',
    summary: 'Resistor - resistance element',
    realWorldExample: 'A 1 kΩ resistor limiting current through an LED.',
  },

  potentiometer: {
    description: 'A three-terminal variable resistor (voltage divider) where the wiper position controls the ratio of resistance from A and B.',
    summary: 'Potentiometer - adjustable voltage divider',
    realWorldExample: 'A 10 kΩ potentiometer acting as a volume knob in an audio amplifier.',
  },

  capacitor: {
    description: 'A two-terminal energy-storage device characterized by capacitance (F), ESR (series resistance), and voltage rating.',
    summary: 'Capacitor - energy storage',
    realWorldExample: 'A 100 µF electrolytic capacitor used for power supply filtering.',
  },

  inductor: {
    description:
      'A two-terminal magnetic element storing energy in a magnetic field. Characterized by inductance (H), series DCR, and saturation current.',
    summary: 'Inductor - magnetic storage',
    realWorldExample: 'A 10 mH inductor in a boost converter circuit.',
  },

  fuse: {
    description: 'An overcurrent protection device that opens permanently when the I²t (energy × time) integral exceeds its rating.',
    summary: 'Fuse - overcurrent protection',
    realWorldExample: 'A 1 A fuse protecting a circuit from short circuits.',
  },

  // Switches
  spst_switch: {
    description: 'A single-pole single-throw latching toggle switch that is either fully closed (conducting) or fully open (non-conducting).',
    summary: 'SPST Switch - toggle',
    realWorldExample: 'A power on/off switch for a device.',
  },

  push_button: {
    description: 'A momentary normally-open push button. Closes only while pressed; opens when released.',
    summary: 'Push Button - momentary contact',
    realWorldExample: 'A doorbell button that you press to ring the bell.',
  },

  // Semiconductors
  led: {
    description: 'A light-emitting diode that glows with intensity proportional to forward current. Available in multiple colors.',
    summary: 'LED - light emitter',
    realWorldExample: 'A red LED indicator that lights up when current flows through it.',
  },

  signal_diode: {
    description: 'A fast switching diode (1N4148 class) commonly used for logic and signal switching. Conducts at ~0.65 V forward voltage.',
    summary: 'Signal Diode - fast rectifier',
    realWorldExample: 'A 1N4148 diode in a logic gate circuit.',
  },

  rectifier_diode: {
    description: 'A power rectifier diode (1N4007 class) used for AC rectification and flyback clamping. Higher forward voltage drop and higher current rating than signal diodes.',
    summary: 'Rectifier Diode - power rectifier',
    realWorldExample: 'A 1N4007 diode across a relay coil to prevent voltage spikes.',
  },

  zener_diode: {
    description: 'A reverse-biased diode that breaks down at a specific Zener voltage, clamping voltage at that level. Used as a voltage regulator.',
    summary: 'Zener Diode - voltage regulator',
    realWorldExample: 'A 5.1 V Zener diode regulating a 12 V supply to 5 V.',
  },

  npn_bjt: {
    description:
      'An NPN bipolar junction transistor (2N2222 / BC547 class) operating as a switch or amplifier. Base current controls collector current.',
    summary: 'NPN BJT - transistor',
    realWorldExample: 'A BC547 transistor amplifying a small signal from a sensor.',
  },

  pnp_bjt: {
    description: 'A PNP bipolar junction transistor (2N2907 / BC557 class) for high-side switching and amplification. Opposite polarity to NPN.',
    summary: 'PNP BJT - transistor',
    realWorldExample: 'A PNP transistor switching a high-side load.',
  },

  n_mosfet: {
    description: 'An N-channel enhancement MOSFET with gate, drain, and source. Conducts when gate voltage exceeds threshold.',
    summary: 'N-MOSFET - gate-driven switch',
    realWorldExample: 'An N-MOSFET driving a motor connected to ground.',
  },

  p_mosfet: {
    description: 'A P-channel enhancement MOSFET. Conducts when gate is pulled to source voltage (or below threshold). Used for high-side switching.',
    summary: 'P-MOSFET - high-side switch',
    realWorldExample: 'A P-MOSFET switching the high side of a motor supply.',
  },

  op_amp: {
    description: 'An operational amplifier with differential input impedance, open-loop gain, and supply rail clipping. Ideal for analog signal processing.',
    summary: 'Op-Amp - amplifier',
    realWorldExample: 'A TL072 op-amp in a low-noise audio preamplifier.',
  },

  logic_gate: {
    description: 'A configurable CMOS logic gate (AND, OR, NOT, NAND, NOR, XOR) for digital logic circuits.',
    summary: 'Logic Gate - digital logic',
    realWorldExample: 'An AND gate controlling an LED based on two input signals.',
  },

  // Electromechanical
  dc_motor: {
    description: 'A permanent-magnet DC motor with armature resistance, inductance, and back-EMF. Stalls under high load or no-load speed spinning.',
    summary: 'DC Motor - electromechanical',
    realWorldExample: 'A 6 V hobby motor used in a robot.',
  },

  relay: {
    description: 'An electromechanical relay with a coil controlling SPDT (single-pole double-throw) contacts. Exhibits hysteresis (pull-in vs. drop-out voltage).',
    summary: 'SPDT Relay - electromagnetic switch',
    realWorldExample: 'A 12 V relay switching AC mains load from a low-current control signal.',
  },

  buzzer: {
    description: 'An active DC buzzer that emits a tone when powered above its activation threshold. Silent below minimum voltage.',
    summary: 'Buzzer - audio output',
    realWorldExample: 'A 5 V buzzer sounding an alarm.',
  },

  // Microcontrollers
  rv32i_mcu: {
    description: 'A 32-bit RISC-V (RV32I) microcontroller with 8 GPIO pins, PWM, ADC, timer, interrupt, UART, and brown-out reset.',
    summary: 'RV32I MCU - RISC-V processor',
    realWorldExample: 'A RISC-V MCU reading a sensor and blinking an LED.',
  },

  mcs51_mcu: {
    description: 'An 8-bit CISC 8051 microcontroller with 8 GPIO pins (Port 1), PWM, ADC, timer, interrupt, UART, and brown-out reset.',
    summary: 'MCS51 MCU - 8051 processor',
    realWorldExample: 'An 8051 MCU in a legacy industrial control system.',
  },

  // Instruments
  voltmeter: {
    description: 'A high-impedance (10 MΩ) voltmeter measuring potential difference between + and − terminals.',
    summary: 'Voltmeter - voltage measurement',
    realWorldExample: 'A multimeter set to DC voltage measuring 5 V across a resistor.',
  },

  ammeter: {
    description: 'A low-burden (10 mΩ) ammeter measuring current flowing from + to −.',
    summary: 'Ammeter - current measurement',
    realWorldExample: 'An in-line ammeter measuring current draw through an LED.',
  },

  scope_probe: {
    description: 'An oscilloscope voltage probe referencing Ground. Displays signal on the oscilloscope with selectable channel (1–4).',
    summary: 'Scope Probe - signal measurement',
    realWorldExample: 'A scope probe measuring a PWM signal from a microcontroller pin.',
  },
};
