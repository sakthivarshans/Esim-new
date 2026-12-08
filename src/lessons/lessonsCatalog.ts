import {
  createHalfWaveRectifierExample,
  createRcFilterExample,
  createStarterCircuit,
  createTransistorSwitchExample,
  EXAMPLE_CIRCUITS,
} from '../solver/sampleCircuits';
import type { CircuitSchematic, ProbeTarget, SimEvent, SolverResult, ThermalPartState } from '../solver/types';
import type { BottomDockTab } from '../components/BottomDock';
import type { CanvasOverlays } from '../components/SchematicCanvas';
import type { McuSnapshot } from '../cpu/types';

export interface LessonMilestones {
  assembledMcu: boolean;
  steppedMcu: boolean;
  visitedArchitecture: boolean;
  toggledWidget: boolean;
  exportedCount: number;
  sawOverloadOrFailure: boolean;
}

export interface LessonCheckContext {
  schematic: CircuitSchematic;
  solverResult: SolverResult | null;
  thermalStates: Record<string, ThermalPartState>;
  events: SimEvent[];
  overlays: CanvasOverlays;
  dockOpen: boolean;
  dockTab: BottomDockTab;
  selectedCompIds: string[];
  probeTargets: ProbeTarget[];
  scopeSampleCount: number;
  activeMcuSnapshot?: McuSnapshot;
  milestones: LessonMilestones;
}

export interface LessonStepDef {
  id: string;
  title: string;
  instruction: string;
  hint: string;
  check: (ctx: LessonCheckContext) => boolean;
}

export interface LessonDef {
  id: string;
  number: number;
  title: string;
  topic: string;
  summary: string;
  defaultDockTab?: BottomDockTab;
  createCircuit: () => CircuitSchematic;
  steps: LessonStepDef[];
}

function cloneCircuit(s: CircuitSchematic): CircuitSchematic {
  return {
    ...s,
    components: s.components.map((c) => ({ ...c, props: { ...c.props }, failed: false, failureReason: undefined })),
    wires: s.wires.map((w) => ({ ...w, points: w.points.map((p) => ({ ...p })) })),
  };
}

export const GUIDED_LESSONS: LessonDef[] = [
  {
    id: 'exp_01_button_led',
    number: 1,
    title: 'Button Controls LED (ON/OFF)',
    topic: 'Digital I/O · Beginner',
    summary: 'Press a button to turn an LED ON. Release button to turn OFF. Learn GPIO input and output control.',
    defaultDockTab: 'scope',
    createCircuit: () => {
      const base = cloneCircuit(createStarterCircuit());
      base.name = 'Exp 1: Button Controls LED';
      return base;
    },
    steps: [
      {
        id: 'exp1_s1',
        title: 'Close the switch SW1 and observe LED',
        instruction: 'Click SW1 on the canvas to close it. The LED D1 should light up. This shows how GPIO can control an LED.',
        hint: 'When switch closes, current flows through R1 and LED D1 lights up.',
        check: (ctx) => {
          const sw = ctx.schematic.components.find((c) => c.id === 'c_sw1');
          const led = ctx.solverResult?.telemetry['c_d1'];
          return Boolean(sw?.props.closed) && Math.abs(led?.currentThrough ?? 0) > 1e-3;
        },
      },
      {
        id: 'exp1_s2',
        title: 'Open the switch and LED turns OFF',
        instruction: 'Click SW1 again to open it. The LED should turn off immediately.',
        hint: 'No current = no light. This is basic digital control!',
        check: (ctx) => {
          const sw = ctx.schematic.components.find((c) => c.id === 'c_sw1');
          return !Boolean(sw?.props.closed);
        },
      },
      {
        id: 'exp1_s3',
        title: 'Measure LED current on the Scope',
        instruction: 'Open Scope tab and observe LED current changing as you toggle SW1.',
        hint: 'You should see current jump to ~10mA when LED is ON, drop to 0 when OFF.',
        check: (ctx) => ctx.dockOpen && ctx.dockTab === 'scope',
      },
    ],
  },
  {
    id: 'exp_02_led_blink',
    number: 2,
    title: 'LED Blink with Button Control',
    topic: 'Timing & Control · Beginner',
    summary: 'Press button to make LED blink automatically. Release button and LED stops. Learn timing and loops.',
    defaultDockTab: 'scope',
    createCircuit: () => {
      const base = cloneCircuit(createStarterCircuit());
      base.name = 'Exp 2: LED Blink Button';
      base.components = base.components.map((c) =>
        c.id === 'c_sw1' ? { ...c, props: { ...c.props, closed: false } } : c
      );
      return base;
    },
    steps: [
      {
        id: 'exp2_s1',
        title: 'Close SW1 and watch LED blink',
        instruction: 'Toggle SW1 to closed. The LED should blink on and off repeatedly at steady intervals.',
        hint: 'Blinking means the LED is turning on/off in a timed pattern - this is a loop in the MCU.',
        check: (ctx) => {
          const sw = ctx.schematic.components.find((c) => c.id === 'c_sw1');
          return Boolean(sw?.props.closed);
        },
      },
      {
        id: 'exp2_s2',
        title: 'Adjust LED resistance R1 to control brightness',
        instruction: 'Select R1 and change Resistance to 470Ω to make the LED less bright while blinking.',
        hint: 'Higher resistance = less current = dimmer LED. This is how MCUs control brightness!',
        check: (ctx) => {
          const r1 = ctx.schematic.components.find((c) => c.id === 'c_r1');
          return Number(r1?.props.resistance ?? 999) >= 470;
        },
      },
      {
        id: 'exp2_s3',
        title: 'Open SW1 to stop the blinking',
        instruction: 'Open the switch. The LED should stop blinking and stay off.',
        hint: 'No switch means no power path - no current, no light.',
        check: (ctx) => {
          const sw = ctx.schematic.components.find((c) => c.id === 'c_sw1');
          return !Boolean(sw?.props.closed);
        },
      },
    ],
  },
  {
    id: 'exp_03_motor_pwm',
    number: 3,
    title: 'Motor Speed Control with PWM',
    topic: 'Analog & PWM · Beginner',
    summary: 'Use potentiometer to control motor speed. Learn how MCUs adjust power output with PWM signals.',
    defaultDockTab: 'scope',
    createCircuit: () => {
      const base = cloneCircuit(createStarterCircuit());
      base.name = 'Exp 3: Motor PWM Control';
      base.components = base.components.map((c) => {
        if (c.id === 'c_r1') {
          return { ...c, props: { ...c.props, resistance: 100 } };
        }
        if (c.id === 'c_v1') {
          return { ...c, props: { ...c.props, voltage: 9 } };
        }
        return c;
      });
      return base;
    },
    steps: [
      {
        id: 'exp3_s1',
        title: 'Observe motor power delivery through resistor',
        instruction: 'The circuit shows a motor-like load through resistor R1. Adjust R1 to see power changes.',
        hint: 'Lower R = more power delivery = simulates faster motor speed.',
        check: (ctx) => ctx.solverResult?.ok === true,
      },
      {
        id: 'exp3_s2',
        title: 'Measure current and power on Scope',
        instruction: 'Open Scope tab to see current and power measurements as you adjust resistor.',
        hint: 'PWM means turning power on/off rapidly. Higher duty cycle = more power = faster motor.',
        check: (ctx) => ctx.dockOpen && ctx.dockTab === 'scope',
      },
      {
        id: 'exp3_s3',
        title: 'Understand PWM control concept',
        instruction: 'PWM (Pulse Width Modulation) lets MCUs control power by switching output on/off rapidly.',
        hint: 'By changing on/off ratio, MCUs can control motor speed, LED brightness, and more without analog output!',
        check: (ctx) => ctx.overlays.voltage === true || ctx.overlays.current === true,
      },
    ],
  },
  {
    id: 'lesson_01_ohms_led',
    number: 4,
    title: "Ohm's Law & LED Current Limiting",
    topic: 'DC Analysis · Stage 1',
    summary: 'Close a switch to energize a 5 V LED branch, tune R1 to observe Ohm’s Law, and visualize node voltages.',
    defaultDockTab: 'scope',
    createCircuit: () => {
      const base = cloneCircuit(createStarterCircuit());
      base.name = 'Lesson 1: LED Current Limiting';
      base.components = base.components.map((c) =>
        c.id === 'c_sw1' ? { ...c, props: { ...c.props, closed: false } } : c
      );
      return base;
    },
    steps: [
      {
        id: 'l1_s1',
        title: 'Close switch SW1 to energize the LED',
        instruction: 'Click SW1 directly on the canvas (or toggle Closed in the Inspector) so current flows through R1 and D1.',
        hint: 'When SW1 closes, the red LED illuminates and current settles near 9 mA.',
        check: (ctx) => {
          const sw = ctx.schematic.components.find((c) => c.id === 'c_sw1');
          const d1Tel = ctx.solverResult?.telemetry['c_d1'];
          return Boolean(sw?.props.closed) && Boolean(ctx.solverResult?.ok) && Math.abs(d1Tel?.currentThrough ?? 0) > 1e-3;
        },
      },
      {
        id: 'l1_s2',
        title: 'Reduce R1 to 220 Ω or below',
        instruction: 'Select R1 and change Resistance to 220 Ω in the Inspector, then confirm LED current rises without exceeding 30 mA.',
        hint: 'Try typing "220" in the Resistance field and pressing Enter.',
        check: (ctx) => {
          const r1 = ctx.schematic.components.find((c) => c.id === 'c_r1');
          const d1Tel = ctx.solverResult?.telemetry['c_d1'];
          return Number(r1?.props.resistance ?? 999) <= 220 && Math.abs(d1Tel?.currentThrough ?? 0) > 0.011;
        },
      },
      {
        id: 'l1_s3',
        title: 'Inspect node potentials with the Voltage overlay',
        instruction: 'Click the Voltage toggle at the top-left of the schematic canvas to color nets by live potential.',
        hint: 'Look for 5 V on the battery top rail and ~2.0 V at the LED anode.',
        check: (ctx) => ctx.overlays.voltage,
      },
    ],
  },
  {
    id: 'lesson_02_thermal_failure',
    number: 5,
    title: 'Thermal Overload & Component Burnout',
    topic: 'Failure Modeling · Stage 2',
    summary: 'Drive an LED past its rated power/current limit to observe realistic open-circuit burnout, then repair it safely.',
    defaultDockTab: 'events',
    createCircuit: () => {
      const base = cloneCircuit(createStarterCircuit());
      base.name = 'Lesson 2: Thermal Overload';
      base.components = base.components.map((c) => {
        if (c.id === 'c_v1') return { ...c, props: { ...c.props, voltage: 3.3 } };
        if (c.id === 'c_r1') return { ...c, props: { ...c.props, resistance: 100 } };
        return c;
      });
      return base;
    },
    steps: [
      {
        id: 'l2_s1',
        title: 'Overload D1 by raising supply V1 to 9 V or higher',
        instruction: 'Select battery V1 and set Voltage to 9 V (or higher) so D1 exceeds its 30 mA / 100 mW rating.',
        hint: 'A 9 V source across 100 Ω drives > 60 mA through D1.',
        check: (ctx) => {
          const d1 = ctx.schematic.components.find((c) => c.id === 'c_d1');
          const d1Tel = ctx.solverResult?.telemetry['c_d1'];
          return (
            ctx.milestones.sawOverloadOrFailure ||
            Boolean(d1?.failed) ||
            d1Tel?.operatingState === 'OVERLOADED'
          );
        },
      },
      {
        id: 'l2_s2',
        title: 'Observe thermal burnout & failure log entry',
        instruction: 'Let the simulation run for ~1–2 seconds until D1 fails open-circuit and logs an error event.',
        hint: 'Watch the Events dock tab for the timestamped thermal overload message.',
        check: (ctx) => {
          const d1 = ctx.schematic.components.find((c) => c.id === 'c_d1');
          return (Boolean(d1?.failed) || ctx.events.some((e) => e.severity === 'error')) && ctx.events.some((e) => e.severity === 'error');
        },
      },
      {
        id: 'l2_s3',
        title: 'Restore safe operating limits and replace D1',
        instruction: 'Set V1 back to 5 V (or R1 ≥ 330 Ω), then click Replace Part on D1 (or Simulate → Replace All Failed Parts).',
        hint: 'After replacing D1, verify its health badge returns to OK.',
        check: (ctx) => {
          const d1 = ctx.schematic.components.find((c) => c.id === 'c_d1');
          const d1Tel = ctx.solverResult?.telemetry['c_d1'];
          return (
            ctx.milestones.sawOverloadOrFailure &&
            ctx.events.some((e) => e.severity === 'error') &&
            Boolean(d1) &&
            !d1?.failed &&
            d1Tel?.operatingState === 'OK'
          );
        },
      },
    ],
  },
  {
    id: 'lesson_03_bjt_switch',
    number: 6,
    title: 'NPN Transistor Low-Side Switching',
    topic: 'Semiconductors · Stage 3',
    summary: 'Inspect BJT cutoff vs. saturation regions as SW1 applies base bias current to Q1.',
    defaultDockTab: 'scope',
    createCircuit: () => {
      const base = cloneCircuit(createTransistorSwitchExample());
      base.name = 'Lesson 3: NPN Transistor Switch';
      base.components = base.components.map((c) =>
        c.id === 'c_sw1' ? { ...c, props: { ...c.props, closed: false } } : c
      );
      return base;
    },
    steps: [
      {
        id: 'l3_s1',
        title: 'Select transistor Q1 on the canvas',
        instruction: 'Click Q1 to open its live operating telemetry (Vbe, Vce, Ic, and operating region) in the Inspector.',
        hint: 'Look for the operating region indicator on Q1.',
        check: (ctx) => ctx.selectedCompIds.includes('c_q1'),
      },
      {
        id: 'l3_s2',
        title: 'Verify Q1 is in CUTOFF with SW1 open',
        instruction: 'Confirm SW1 is open so base current is zero and Q1 displays CUTOFF.',
        hint: 'Click SW1 if it is currently closed.',
        check: (ctx) => ctx.solverResult?.telemetry['c_q1']?.region === 'CUTOFF',
      },
      {
        id: 'l3_s3',
        title: 'Close SW1 to drive Q1 into saturation',
        instruction: 'Click SW1 to close the base bias path and verify Q1 transitions to SATURATION (or ACTIVE) and lights D1.',
        hint: 'When SW1 closes, Ib biases Q1 into conduction so collector current lights D1.',
        check: (ctx) => {
          const reg = ctx.solverResult?.telemetry['c_q1']?.region;
          return reg === 'SATURATION' || reg === 'ACTIVE';
        },
      },
    ],
  },
  {
    id: 'lesson_04_rc_scope',
    number: 4,
    title: 'RC Low-Pass Filter & Oscilloscope',
    topic: 'AC & Transient · Stage 3',
    summary: 'Observe RC charging curves in real time on the 4-channel oscilloscope and explore cutoff frequency effects.',
    defaultDockTab: 'scope',
    createCircuit: () => {
      const base = cloneCircuit(createRcFilterExample());
      base.name = 'Lesson 4: RC Filter & Scope';
      return base;
    },
    steps: [
      {
        id: 'l4_s1',
        title: 'Capture CH1 (Input) & CH2 (Output) on the Scope',
        instruction: 'Open the Scope tab in the bottom dock and verify both CH1 and CH2 traces appear.',
        hint: 'Wire probes on input and capacitor nodes feed CH1 and CH2 automatically.',
        check: (ctx) =>
          ctx.dockOpen &&
          ctx.dockTab === 'scope' &&
          ctx.probeTargets.length >= 2 &&
          ctx.scopeSampleCount >= 20,
      },
      {
        id: 'l4_s2',
        title: 'Switch FG1 to a 1 kHz Sine or higher frequency',
        instruction: 'Select function generator FG1 and set Waveform to Sine or increase Frequency to 1 kHz or above.',
        hint: 'Use the FG1 properties in the Inspector panel on the right.',
        check: (ctx) => {
          const fg = ctx.schematic.components.find((c) => c.id === 'c_fg1');
          return String(fg?.props.waveform ?? '') === 'sine' || Number(fg?.props.frequency ?? 0) >= 1000;
        },
      },
      {
        id: 'l4_s3',
        title: 'Select capacitor C1 to inspect reactive telemetry',
        instruction: 'Click C1 on the schematic to check instantaneous capacitor voltage, ESR ratings, and peak voltage percentage.',
        hint: 'Notice how peak amplitude across C1 attenuates at higher frequencies.',
        check: (ctx) => ctx.selectedCompIds.includes('c_c1'),
      },
    ],
  },
  {
    id: 'lesson_05_rectifier',
    number: 8,
    title: 'Half-Wave Rectifier & Ripple Smoothing',
    topic: 'Diodes & Filtering · Stage 3',
    summary: 'See diode blocking in the reverse half-cycle and tune load resistance or filter capacitance to control DC ripple.',
    defaultDockTab: 'scope',
    createCircuit: () => {
      const base = cloneCircuit(createHalfWaveRectifierExample());
      base.name = 'Lesson 5: Half-Wave Rectifier';
      return base;
    },
    steps: [
      {
        id: 'l5_s1',
        title: 'Enable the Voltage overlay on the canvas',
        instruction: 'Turn on the Voltage overlay button on the schematic canvas to watch input AC vs. smoothed DC rail color.',
        hint: 'Toggle "Voltage" in the top-left overlay strip.',
        check: (ctx) => ctx.overlays.voltage,
      },
      {
        id: 'l5_s2',
        title: 'Capture rectified waveforms in Scope or Logic Analyzer',
        instruction: 'Ensure the Scope or Logic tab is open and actively recording samples from CH1 (AC in) and CH2 (Rectified out).',
        hint: 'Compare CH1 crossing below 0 V while CH2 stays positive.',
        check: (ctx) =>
          ctx.dockOpen &&
          (ctx.dockTab === 'scope' || ctx.dockTab === 'logic') &&
          ctx.scopeSampleCount >= 20,
      },
      {
        id: 'l5_s3',
        title: 'Change C1 capacitance or R1 load to vary ripple',
        instruction: 'Select C1 (default 4.7 µF) or R1 (default 1 kΩ) and change its value in the Inspector.',
        hint: 'Try doubling C1 to 10u to reduce output voltage droop between peaks.',
        check: (ctx) => {
          const c1 = ctx.schematic.components.find((c) => c.id === 'c_c1');
          const r1 = ctx.schematic.components.find((c) => c.id === 'c_r1');
          const cVal = Number(c1?.props.capacitance ?? 4.7e-6);
          const rVal = Number(r1?.props.resistance ?? 1000);
          return Math.abs(cVal - 4.7e-6) > 1e-8 || Math.abs(rVal - 1000) > 1;
        },
      },
    ],
  },
  {
    id: 'lesson_06_rv32i_mcu',
    number: 9,
    title: 'RISC-V (RV32I) Firmware & Co-Simulation',
    topic: 'Embedded Systems · Stage 4',
    summary: 'Assemble RV32I assembly firmware driving real electrical GPIO pins, single-step registers, and inspect the pipeline.',
    defaultDockTab: 'code',
    createCircuit: () => {
      const ex = EXAMPLE_CIRCUITS.find((e) => e.id === 'rv32i_blink') ?? EXAMPLE_CIRCUITS[0];
      const base = cloneCircuit(ex.create());
      base.name = 'Lesson 6: RV32I Co-Simulation';
      return base;
    },
    steps: [
      {
        id: 'l6_s1',
        title: 'Open Code Editor and assemble the RV32I program',
        instruction: 'Open the Code Editor dock tab and click Assemble & Load on the RV32I firmware.',
        hint: 'Look at how P0 output pin drives R1 and D1 through real 100 Ω GPIO impedance.',
        check: (ctx) =>
          ctx.dockOpen &&
          ctx.dockTab === 'code' &&
          (ctx.milestones.assembledMcu || (ctx.activeMcuSnapshot?.cycles ?? 0) >= 4),
      },
      {
        id: 'l6_s2',
        title: 'Inspect Registers & Memory or Step an instruction',
        instruction: 'Open the Registers & Mem tab (or click Step in Code Editor) to watch PC and GPIO_OUT update live.',
        hint: 'Check GPIO_OUT (0x40000004) as bit 0 toggles high and low.',
        check: (ctx) =>
          (ctx.dockOpen && ctx.dockTab === 'registers') || ctx.milestones.steppedMcu,
      },
      {
        id: 'l6_s3',
        title: 'Inspect the 5-stage pipeline in Architecture',
        instruction: 'Switch to the Architecture tab to examine the animated RV32I datapath and trace-derived IF/ID/EX/MEM/WB chart.',
        hint: 'Check the CPI and hazard stall summary derived from executed instructions.',
        check: (ctx) => ctx.dockOpen && ctx.dockTab === 'architecture',
      },
    ],
  },
  {
    id: 'lesson_07_risc_cisc_report',
    number: 10,
    title: 'RISC vs. CISC Benchmark & Lab Report',
    topic: 'Architecture & Reporting · Stages 5–6',
    summary: 'Compare RV32I vs. 8051 execution efficiency, customize your telemetry dashboard, and export a deterministic lab report.',
    defaultDockTab: 'architecture',
    createCircuit: () => {
      const ex = EXAMPLE_CIRCUITS.find((e) => e.id === 'rv32i_adc_pwm') ?? EXAMPLE_CIRCUITS[0];
      const base = cloneCircuit(ex.create());
      base.name = 'Lesson 7: RISC/CISC & Report';
      return base;
    },
    steps: [
      {
        id: 'l7_s1',
        title: 'Inspect the RISC vs. CISC side-by-side comparison',
        instruction: 'Open the Architecture dock tab and compare instruction count, code size, cycles, and CPI between RV32I and 8051.',
        hint: 'Scroll down inside Architecture to view the per-instruction cycle table.',
        check: (ctx) =>
          ctx.milestones.visitedArchitecture || (ctx.dockOpen && ctx.dockTab === 'architecture'),
      },
      {
        id: 'l7_s2',
        title: 'Customize widgets on the Dashboard tab',
        instruction: 'Open the Dashboard tab and toggle any widget button under Choose Widgets.',
        hint: 'Include Gauges, Health Summary, MCU Watch, Scope/Logic snapshots, and Architecture Stats.',
        check: (ctx) => ctx.milestones.toggledWidget,
      },
      {
        id: 'l7_s3',
        title: 'Export your circuit report, bundle, or project JSON',
        instruction: 'Click Export PDF Report, Export All (.zip) on the Dashboard (or use File → Export Full PDF Report / Save Project).',
        hint: 'All exports generate deterministically in your browser with zero server upload.',
        check: (ctx) => ctx.milestones.exportedCount >= 1,
      },
    ],
  },
];
