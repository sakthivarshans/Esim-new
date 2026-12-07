import type { ContentBlock, PartDoc, DocsPage } from './types';

/**
 * COMPLETE COMPONENT DOCUMENTATION
 * All 29 components with beginner-friendly detail
 */

export const COMPLETE_PARTS_DOCS: Record<string, PartDoc> = {
  // ============================================================================
  // SOURCES & GROUND (4 components)
  // ============================================================================

  ground: {
    description: 'The 0V reference point. Every circuit MUST have one ground connection.',
    summary: 'Ground - voltage reference point',
    realWorldExample: 'In your house, the negative terminal of a battery pack. In a wall power supply, the neutral wire.',
    pinExplanations: {
      gnd: 'The ground connection. This is 0V. Connect your circuit return path here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Why Ground Matters' },
      { type: 'p', text: 'Voltage is always measured BETWEEN two points. Ground is the reference point (0V). Every other voltage is measured relative to ground.' },
      { type: 'h3', text: 'How to Wire It' },
      {
        type: 'ol',
        items: [
          'Place a Ground component on your schematic.',
          'Connect its single pin to the negative rail or the return path of your circuit.',
          'If you forget to add Ground, the simulator will show error: "has no ground reference".',
        ],
      },
      { type: 'h3', text: 'Common Mistakes' },
      { type: 'warn', text: 'Mistake: Placing Ground but not connecting it. Always ensure Ground is physically connected to your circuit, not floating alone.' },
      { type: 'warn', text: 'Mistake: Having multiple disconnected grounds. If part of your circuit is not connected to the same ground, those parts are "floating" and their voltage is undefined.' },
      {
        type: 'tip',
        text: 'Pro Tip: Think of Ground like the "return wire" in a battery circuit. The positive terminal goes out to your load, and Ground is how the current flows back.',
      },
    ],
  },

  battery: {
    description: 'A DC voltage source with internal resistance and maximum current limit. Models a real battery.',
    summary: 'DC Battery - voltage power source',
    realWorldExample: 'A 5V rechargeable battery pack powering a circuit. Or a 9V battery in a guitar pedal.',
    pinExplanations: {
      pos: 'Positive terminal (+). Higher voltage. Connect here to supply power.',
      neg: 'Negative terminal (−). Lower voltage. Usually connected to Ground (0V).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Understanding Battery Properties' },
      {
        type: 'table',
        headers: ['Property', 'What It Means', 'Example'],
        rows: [
          ['Voltage', 'The electrical "push" the battery provides', '5V means 5 volts pushing current'],
          ['Internal Resistance', 'Real batteries have small resistance inside', '0.1Ω slows current as battery ages'],
          ['Max Current', 'Maximum current the battery can supply', '2A means battery stops if you demand more'],
        ],
      },
      { type: 'h3', text: 'Step-by-Step: Build Your First Battery Circuit' },
      {
        type: 'ol',
        items: [
          'Place a Battery (default: 5V) on the canvas.',
          'Place a Ground component.',
          'Draw a wire from Battery + terminal.',
          'Draw a wire from Battery − terminal to the Ground pin.',
          'Press Run. You now have a working voltage source: +5V relative to Ground.',
          'Add a Voltmeter between + and Ground to see it displays 5V.',
        ],
      },
      { type: 'h3', text: 'What Voltage Means' },
      {
        type: 'p',
        text: 'If Battery voltage = 5V and it\'s connected to Ground (0V), then the + terminal is at +5V. If you measure between + and Ground, you get 5V. If you measure between − and Ground, you get 0V.',
      },
      { type: 'h3', text: 'Common Mistakes' },
      { type: 'warn', text: 'Mistake: Connecting + and − directly together (short circuit). The simulator will error or show extreme current.' },
      { type: 'warn', text: 'Mistake: Not connecting the − terminal to anything. Voltage has nowhere to flow; use Ground.' },
      {
        type: 'tip',
        text: 'The Internal Resistance slows down current as the battery drains. Set it to 0.1Ω to model a real battery, or 0.01Ω for an ideal supply.',
      },
    ],
    operatingStates: [
      { type: 'p', text: 'Normal: Battery voltage appears on output. Current flows out + and returns through −.' },
      {
        type: 'p',
        text: 'Overloaded: If circuit demands more current than Max Current, the battery will show it is at its limit and may eventually fail.',
      },
    ],
    commonMistakes: [
      {
        type: 'warn',
        text: 'Shorted (short circuit): If you connect + directly to Ground, the battery tries to supply infinite current. In Realistic mode, it fails. In Warn Only mode, you see the error but circuit continues.',
      },
      { type: 'warn', text: 'Missing Ground: Every battery must have its − terminal connected to Ground, directly or through other components.' },
    ],
  },

  bench_supply: {
    description: 'A regulated lab power supply with Constant Voltage (CV) and Constant Current (CC) limiting. Mimics professional lab equipment.',
    summary: 'Bench Power Supply - adjustable regulated source',
    realWorldExample: 'A Rigol power supply in an electronics lab. Set Voltage to 12V and Current Limit to 1A. Connect any load, and the supply adjusts to deliver 12V at up to 1A.',
    pinExplanations: {
      pos: 'Positive output terminal.',
      neg: 'Negative output terminal (usually to Ground).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Three Key Properties' },
      {
        type: 'table',
        headers: ['Property', 'What It Controls'],
        rows: [
          ['Set Voltage', 'The output voltage you want (0-60V). The supply tries to maintain this.'],
          ['Current Limit', 'Maximum current allowed (0.001-20A). If circuit demands more, supply limits it.'],
          ['Output Enabled', 'Turn the supply on/off (true/false). Like flipping the power switch.'],
        ],
      },
      { type: 'h3', text: 'Example: Safe LED Power Supply' },
      {
        type: 'ol',
        items: [
          'Place a Bench Supply. Set: 5V, 100mA current limit.',
          'Place an LED, resistor (1kΩ), and Ground.',
          'Wire: Supply + → Resistor → LED anode → LED cathode → Ground, and Supply − → Ground.',
          'Run the simulation. The LED lights up at a safe brightness.',
          'The current limit protects the circuit: even if you miscalculate resistor values, supply won\'t exceed 100mA.',
        ],
      },
      { type: 'h3', text: 'Constant Current Mode' },
      {
        type: 'p',
        text: 'If your circuit demands MORE current than the limit, the supply voltage will drop to maintain the limit. This is intentional—it protects your circuit.',
      },
      {
        type: 'example',
        exampleId: 'bench_supply_example',
        description: 'See: Bench Supply powering an LED',
      },
    ],
  },

  function_gen: {
    description: 'A signal generator producing sine, square, or triangle waves. Used for testing circuits with AC signals.',
    summary: 'Function Generator - waveform source',
    realWorldExample: 'A 1kHz square wave used to test a filter circuit, or a 60Hz sine wave simulating AC power.',
    pinExplanations: {
      pos: 'Positive signal output.',
      neg: 'Negative signal output (reference).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Wave Properties' },
      {
        type: 'table',
        headers: ['Property', 'Meaning'],
        rows: [
          ['Waveform', 'Shape: Sine (smooth), Square (on/off), Triangle (ramp up/down)'],
          ['Frequency', 'How fast the wave repeats (Hz). 1kHz = 1000 cycles per second.'],
          ['Amplitude', 'Peak voltage (how high the wave goes). 2.5V amplitude = ±2.5V swing.'],
          ['DC Offset', 'Baseline shift. 0V offset: wave swings from -2.5V to +2.5V. 2.5V offset: 0V to 5V.'],
          ['Duty Cycle', 'For square waves only. 50% = equal on/off time. 75% = 3× longer on than off.'],
        ],
      },
      { type: 'h3', text: 'Example: 1kHz Test Signal' },
      {
        type: 'ol',
        items: [
          'Place Function Generator. Settings: Square, 1kHz, 2.5V amplitude, 2.5V offset.',
          'This produces a square wave oscillating between 0V and 5V at 1000 cycles per second.',
          'Attach a Scope probe to see the waveform in the oscilloscope panel.',
          'Now you have a test signal for checking if your circuit responds correctly.',
        ],
      },
      { type: 'h3', text: 'Understanding Sine vs Square' },
      {
        type: 'ul',
        items: [
          'Sine: Smooth, natural, used for AC power simulation. Good for audio and analog circuits.',
          'Square: Abrupt on/off, used for digital logic and timing. Good for testing switch response.',
          'Triangle: Linear ramp, used for testing linearity. Good for precision circuits.',
        ],
      },
    ],
  },

  // ============================================================================
  // PASSIVES (5 components)
  // ============================================================================

  resistor: {
    description: 'A passive component that opposes current flow, following Ohms Law: V = I × R. Dissipates electrical energy as heat.',
    summary: 'Resistor - current limiting element',
    realWorldExample: 'A 1kΩ resistor limiting LED current to safe levels. Or a 10kΩ pull-up resistor on a microcontroller input pin.',
    pinExplanations: {
      a: 'Terminal 1 (no polarity - can be connected either way).',
      b: 'Terminal 2 (no polarity - can be connected either way).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Ohms Law & Resistor Sizing' },
      {
        type: 'p',
        text: 'The fundamental equation: V = I × R, or rearranged: R = V / I. If you want 10mA through a 5V circuit: R = 5V / 0.01A = 500Ω.',
      },
      { type: 'h3', text: 'Why Resistors Matter' },
      {
        type: 'ul',
        items: [
          'Limit current to safe levels (e.g., prevent LED burnout).',
          'Create voltage dividers (reduce voltage to lower levels).',
          'Set timing in RC circuits (resistor + capacitor).',
          'Terminate transmission lines (high-speed signals).',
        ],
      },
      { type: 'h3', text: 'Step-by-Step: LED + Resistor Circuit' },
      {
        type: 'ol',
        items: [
          'Place Battery (5V), Resistor (1kΩ), LED (red), Ground.',
          'Wire: Battery + → Resistor terminal A → Resistor terminal B → LED anode → LED cathode → Ground, and Battery − → Ground.',
          'Run simulation. LED lights up dimly but safely.',
          'Calculate current: (5V - 2V LED drop) / 1000Ω = 3mA. Well below 30mA limit.',
          'If you used 100Ω instead: (5V - 2V) / 100Ω = 30mA. LED runs at full brightness but risks burnout.',
        ],
      },
      { type: 'h3', text: 'Understanding Power Rating' },
      {
        type: 'p',
        text: 'Power dissipation: P = I² × R. If 30mA flows through 1kΩ: P = (0.03)² × 1000 = 0.9W. A 0.25W resistor will overheat and fail. Use at least 1W rating.',
      },
      {
        type: 'warn',
        text: 'If resistor is overloaded (exceeds power rating), it burns open (fails to 0Ω, no current flows). Your circuit stops working.',
      },
      {
        type: 'tip',
        text: 'Standard resistor values: 10, 22, 47, 100, 220, 470, 1k, 2.2k, 4.7k, 10k, 22k, 47k, 100k Ω. Use these for real circuits.',
      },
    ],
    commonMistakes: [
      {
        type: 'warn',
        text: 'Too small resistance: 10Ω in a 5V circuit = 500mA. This burns out most components. Always calculate first.',
      },
      { type: 'warn', text: 'Wrong power rating: 1mA × 1kΩ = 1mW, but resistor rated 0.25W. Seems fine. But repeated use or heat aging can cause failure. Use safety margin.' },
      {
        type: 'tip',
        text: 'Resistor color code: Brown=1, Red=2, Orange=3, Yellow=4, Green=5, Blue=6, Violet=7, Grey=8, White=9, Black=0. Brown-Black-Red = 1-0 × 100Ω = 1000Ω.',
      },
    ],
  },

  potentiometer: {
    description: 'A three-terminal variable resistor (voltage divider). The wiper position adjusts the resistance and voltage output.',
    summary: 'Potentiometer - adjustable voltage divider',
    realWorldExample: 'A volume knob in a speaker: rotating it changes resistance, changing audio level. Or a brightness control in a lamp.',
    pinExplanations: {
      a: 'Terminal A (one end of resistive element).',
      wiper: 'Wiper (adjustable contact). Voltage here depends on position.',
      b: 'Terminal B (other end of resistive element).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'How Potentiometer Works' },
      {
        type: 'p',
        text: 'Inside is a resistive element from A to B. The wiper (W) slides along it. If you apply voltage A→B, the output at W is a fraction of that voltage, determined by wiper position.',
      },
      {
        type: 'table',
        headers: ['Wiper Position', 'Resistance A-W', 'Resistance W-B', 'Voltage at W (if 5V from A to B)'],
        rows: [
          ['0% (at A)', '0Ω', '10kΩ', '0V'],
          ['50% (center)', '5kΩ', '5kΩ', '2.5V'],
          ['100% (at B)', '10kΩ', '0Ω', '5V'],
        ],
      },
      { type: 'h3', text: 'Example: Volume Control' },
      {
        type: 'ol',
        items: [
          'Place Potentiometer (10kΩ), 5V battery, ground, and an oscilloscope probe.',
          'Wire: Battery + → Potentiometer A. Potentiometer W → Scope Probe. Potentiometer B → Ground. Battery − → Ground.',
          'Run. Adjust wiper position (0%-100%).',
          'See voltage at W change smoothly from 0V to 5V as you move the wiper.',
          'This is a volume control: wiper position = volume level.',
        ],
      },
      { type: 'h3', text: 'Common Mistake: 2-Pin vs 3-Pin' },
      {
        type: 'warn',
        text: 'If you only connect A and W (ignoring B), you have a rheostat (variable resistor), not a voltage divider. Total resistance changes, but no voltage division occurs.',
      },
      {
        type: 'tip',
        text: 'For best results, always connect all three terminals: A and B to your voltage source, W to your load. This prevents loading effects.',
      },
    ],
  },

  capacitor: {
    description: 'A device that stores electrical energy in an electric field. Blocks DC but passes AC. Used for filtering, timing, and energy storage.',
    summary: 'Capacitor - energy storage element',
    realWorldExample: 'A 100µF capacitor smoothing power supply ripple. Or a timing capacitor in a 555 timer circuit.',
    pinExplanations: {
      a: 'Positive terminal (for polarized capacitors like electrolytics). Has + symbol.',
      b: 'Negative terminal (for polarized capacitors). Connected to Ground.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Capacitor Properties' },
      {
        type: 'table',
        headers: ['Property', 'What It Does'],
        rows: [
          ['Capacitance', 'Energy storage ability (Farads). 1µF stores less energy than 1mF.'],
          ['Voltage Rating', 'Maximum voltage before breakdown. 50V rating means danger above 50V.'],
          ['Type', 'Ceramic (non-polarized) or Electrolytic (polarized - polarity matters).'],
          ['ESR', 'Internal resistance. Lower is better. 0.05Ω is excellent; 1Ω is poor.'],
        ],
      },
      { type: 'h3', text: 'Time Constant: RC' },
      {
        type: 'p',
        text: 'When capacitor charges through resistor: Time Constant = R × C. Example: 1kΩ × 100µF = 0.1 seconds. Capacitor charges to 63% in 0.1s.',
      },
      { type: 'h3', text: 'Example: RC Low-Pass Filter' },
      {
        type: 'ol',
        items: [
          'Place 1kΩ resistor, 10µF capacitor, function generator (1kHz square wave), and scope probe.',
          'Wire: FG + → Resistor → (junction point, attach scope probe here) → Capacitor → Ground. FG − → Ground.',
          'Run. Look at scope.',
          'Without capacitor: square wave appears at junction.',
          'With capacitor: capacitor blocks high-frequency changes, output becomes a smooth ramp or triangle wave.',
          'Time constant: 1kΩ × 10µF = 0.01s = 10ms. This smooths 1kHz signals.',
        ],
      },
      { type: 'h3', text: 'Ceramic vs Electrolytic' },
      {
        type: 'ul',
        items: [
          'Ceramic: Non-polarized (can install either way), small values (1nF-10µF), low ESR.',
          'Electrolytic: Polarized (+ must go to higher voltage), large values (1µF-10mF), higher ESR.',
        ],
      },
      { type: 'warn', text: 'Polarity mistake (electrolytic): If you connect backwards, capacitor fails catastrophically (explosion risk in real hardware). Always double-check + and − markings.' },
      {
        type: 'tip',
        text: 'For power supply smoothing, use large electrolytic (100µF+) for DC rail. For signal coupling, use small ceramic (1µF-10µF).',
      },
    ],
  },

  inductor: {
    description: 'A device that stores energy in a magnetic field. Opposes changes in current. Requires time for current to change.',
    summary: 'Inductor - magnetic storage element',
    realWorldExample: 'A 10mH inductor in a boost converter. Or a choke in power supplies to smooth current.',
    pinExplanations: {
      a: 'Terminal 1.',
      b: 'Terminal 2.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Inductor Behavior' },
      {
        type: 'ul',
        items: [
          'Inductance (H): Resistance to current change. 1H inductor strongly opposes sudden current changes.',
          'DCR: DC resistance of the wire. 0.1Ω means inductor acts like 0.1Ω resistor for steady DC current.',
          'Saturation Current: Maximum before magnetic core saturates. Above this, inductance degrades.',
        ],
      },
      { type: 'h3', text: 'Time Constant: L/R' },
      {
        type: 'p',
        text: 'When inductor energizes through resistor: Time Constant = L / R. Example: 10mH / 10Ω = 0.001s = 1ms. Current reaches 63% in 1ms.',
      },
      { type: 'h3', text: 'Example: RL Switching Circuit' },
      {
        type: 'ol',
        items: [
          'Place 10mH inductor, 10Ω resistor, 5V battery, switch, and scope probe on inductor current.',
          'Wire: Battery + → Switch → Resistor → Inductor → Ground. Battery − → Ground.',
          'Run. Close switch.',
          'Scope shows current rising slowly (1ms time constant). Without inductor, it would rise instantly.',
          'Open switch. Scope shows current decay. This is why inductors need flyback diodes in relay circuits.',
        ],
      },
      { type: 'warn', text: 'Inductor energy release: When you suddenly cut current to an inductor, it tries to maintain current flow, creating a voltage spike. Can damage transistors. Always add a diode across inductors in switching circuits.' },
      {
        type: 'tip',
        text: 'Inductors and capacitors together create resonant LC circuits (oscillation). Used in radio tuning, power converters, and filter designs.',
      },
    ],
  },

  fuse: {
    description: 'A one-time overcurrent protection device. Opens permanently when I²t energy exceeds rating. Prevents fire/damage.',
    summary: 'Fuse - overcurrent protection',
    realWorldExample: 'A 1A fuse in a battery pack. If short circuit occurs, fuse melts and breaks the circuit before fires start.',
    pinExplanations: {
      a: 'Terminal 1.',
      b: 'Terminal 2.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'How Fuse Works' },
      {
        type: 'p',
        text: 'Fuse has a thin wire inside. Current flows normally until overcurrent occurs. The wire heats up. When I²t energy exceeds rating, wire melts and circuit opens (no more current).',
      },
      { type: 'h3', text: 'Two Key Properties' },
      {
        type: 'table',
        headers: ['Property', 'Meaning'],
        rows: [
          ['Current Rating', '1A fuse: continuous current up to 1A is safe. Above 1A, heating begins.'],
          ['I²t Rating', 'Energy rating. 0.05 A²s means fuse melts after 0.05 A²seconds of overcurrent.'],
        ],
      },
      { type: 'h3', text: 'Example: Battery Protection' },
      {
        type: 'ol',
        items: [
          'Place 5V battery, 1A fuse, switch, and 100mA load resistor.',
          'Wire: Battery + → Fuse → Switch → Resistor → Ground. Battery − → Ground.',
          'Run. Simulate normal operation: 100mA through fuse (safe).',
          'Now remove resistor and add direct short (wire from fuse to ground).',
          'Current shoots to 50A (limited by battery). Fuse melts in milliseconds.',
          'Fuse fails (opens). Circuit stops. Battery protected from fire.',
        ],
      },
      { type: 'warn', text: 'Once fuse fails, it stays open. You must replace it. Use correct rating: too small and it nuisance-blows; too large and it doesn\'t protect.' },
      {
        type: 'tip',
        text: 'Always put fuse as FIRST component after power source, before any loads. This ensures protection of entire circuit.',
      },
    ],
  },

  // ============================================================================
  // SWITCHES (2 components)
  // ============================================================================

  spst_switch: {
    description: 'Single-Pole Single-Throw toggle switch. Either fully open (no current) or fully closed (full current). Latching - stays in position.',
    summary: 'SPST Switch - simple toggle',
    realWorldExample: 'An on/off switch for a light. Or a power switch on a device.',
    pinExplanations: {
      a: 'Terminal 1.',
      b: 'Terminal 2.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Two States' },
      {
        type: 'ul',
        items: [
          'Open: No current flows (resistance = very high).',
          'Closed: Full current flows (resistance = nearly 0Ω).',
        ],
      },
      { type: 'h3', text: 'Example: LED On/Off Switch' },
      {
        type: 'ol',
        items: [
          'Place 5V battery, 1kΩ resistor, LED, switch, and ground.',
          'Wire: Battery + → Switch → Resistor → LED anode → LED cathode → Ground. Battery − → Ground.',
          'Run. Set switch property to Closed=false (open). LED is off.',
          'Change switch property to Closed=true. LED lights up.',
          'Toggle the property back and forth to see LED turn on/off.',
        ],
      },
      { type: 'h3', text: 'Real-World Usage' },
      {
        type: 'ul',
        items: [
          'Power on/off switch: Controls main circuit power.',
          'Mode selector: Switches between different loads (light 1 or light 2, but not both).',
          'Protection bypass: Opens a circuit for safety.',
        ],
      },
      {
        type: 'tip',
        text: 'SPST = one switch position controlling one circuit. SPDT has 3 terminals and 2 positions. DPST has 2 switches. We\'ll see DPDT relay later.',
      },
    ],
  },

  push_button: {
    description: 'Momentary normally-open push button. Closes ONLY when pressed; opens when released. No latching.',
    summary: 'Push Button - momentary contact',
    realWorldExample: 'A doorbell button. A game controller button. A microwave start button.',
    pinExplanations: {
      a: 'Terminal 1.',
      b: 'Terminal 2.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Two States' },
      {
        type: 'ul',
        items: [
          'Released: Open (no current). Normal resting state.',
          'Pressed: Closed (current flows). Temporary state only while held.',
        ],
      },
      { type: 'h3', text: 'Example: Push Button to Trigger LED Flash' },
      {
        type: 'ol',
        items: [
          'Place 5V battery, 1kΩ resistor, LED, push button, and ground.',
          'Wire: Battery + → Push Button → Resistor → LED anode → LED cathode → Ground. Battery − → Ground.',
          'Run. Set push button property Pressed=false. LED is off.',
          'Change to Pressed=true. LED lights up only while pressed.',
          'Change back to false. LED goes off immediately.',
        ],
      },
      { type: 'h3', text: 'Debouncing' },
      {
        type: 'p',
        text: 'Real buttons don\'t close cleanly. They bounce (open-close-open-close multiple times) in milliseconds. For microcontroller buttons, add debounce in code (wait 20ms after detecting press).',
      },
      {
        type: 'tip',
        text: 'For microcontroller: Put pull-up resistor (10kΩ) from button to +5V. When button pressed, it grounds the input. Without pull-up, pin floats (undefined voltage).',
      },
    ],
  },

  // ============================================================================
  // SEMICONDUCTORS - DIODES & LEDs (4 components)
  // ============================================================================

  led: {
    description: 'Light-emitting diode. Emits light when forward current flows. Brightness proportional to current. Available in multiple colors.',
    summary: 'LED - light emitter',
    realWorldExample: 'An indicator light showing device power. Or RGB LED color mixing in a smart bulb.',
    pinExplanations: {
      anode: 'Positive leg (longer leg usually). Connected to + side of circuit through resistor.',
      cathode: 'Negative leg (shorter leg usually). Connected to Ground.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Understanding LED Polarity' },
      {
        type: 'p',
        text: 'LEDs have two leads: Anode (+) and Cathode (−). Current MUST flow in correct direction (anode to cathode through the LED). If reversed, LED blocks all current and doesn\'t light.',
      },
      { type: 'h3', text: 'LED Voltage Drop' },
      {
        type: 'table',
        headers: ['Color', 'Forward Voltage', 'Normal Operating Current'],
        rows: [
          ['Red', '~2.0V', '15-20mA'],
          ['Green', '~2.15V', '15-20mA'],
          ['Yellow', '~2.05V', '15-20mA'],
          ['Blue', '~3.1V', '15-20mA'],
          ['White', '~3.2V', '15-20mA'],
        ],
      },
      { type: 'h3', text: 'Step-by-Step: Build a Red LED Circuit (MOST IMPORTANT)' },
      {
        type: 'ol',
        items: [
          '**Step 1:** Determine voltage available: 5V battery.',
          '**Step 2:** Desired LED current: 15mA (for good brightness, long life).',
          '**Step 3:** LED voltage drop: Red = 2.0V.',
          '**Step 4:** Voltage across resistor: 5V - 2.0V = 3.0V.',
          '**Step 5:** Calculate resistor: R = V / I = 3.0V / 0.015A = 200Ω. Use nearest standard: 220Ω.',
          '**Step 6:** Wire: Battery + (5V) → 220Ω resistor → LED anode (long leg) → LED cathode (short leg) → Ground, and Battery − → Ground.',
          '**Step 7:** Run simulator. LED lights up at safe brightness.',
          '**Step 8:** Measure current in ammeter (should be ~14mA). Measure voltage across LED (should be ~2.0V). Verify math!',
        ],
      },
      { type: 'h3', text: 'Why Series Resistor is CRITICAL' },
      {
        type: 'p',
        text: 'Without resistor: Battery (5V) → LED (2V drop) → current flows until something fails. But LEDs have no current limit—they\'ll draw 1A+ and burn instantly. The resistor is the ONLY thing stopping infinite current.',
      },
      {
        type: 'example',
        exampleId: 'led_example',
        description: 'See: Red LED + 220Ω resistor circuit',
      },
      { type: 'h3', text: 'LED Brightness Control' },
      {
        type: 'ul',
        items: [
          'Increase resistor → less current → dimmer LED.',
          'Decrease resistor → more current → brighter LED (but risk burnout).',
          'Use potentiometer in series → smooth brightness control.',
          'Use PWM from microcontroller → efficient brightness control.',
        ],
      },
      {
        type: 'warn',
        text: 'Common Mistake: Connecting LED directly to battery with no resistor. LED burns in milliseconds. ALWAYS use series resistor.',
      },
      {
        type: 'warn',
        text: 'Polarity Error: Anode (long leg, flat edge is cathode) MUST connect to + side. If reversed, no light.',
      },
      {
        type: 'tip',
        text: 'Pro Tip: If LED seems dim even with correct resistor, verify polarity first. Then check current with ammeter (should be 10-20mA for visible glow).',
      },
    ],
    commonMistakes: [
      {
        type: 'warn',
        text: 'No resistor: LED draws unlimited current, burns open (failed). Result: LED never lights again. Always use resistor.',
      },
      { type: 'warn', text: 'Wrong resistor: 10Ω = too much current, LED burns. 100kΩ = too little current, LED very dim or off. Use calculated value ±20%.' },
      {
        type: 'tip',
        text: 'If you miscalculate and use 100Ω (too small), simulator shows health badge as "overloaded." Fix resistor value and reset simulation.',
      },
    ],
  },

  signal_diode: {
    description: 'Fast switching diode (1N4148 class). Conducts at ~0.65V forward voltage. Used for logic, switching, and protection.',
    summary: 'Signal Diode - fast rectifier',
    realWorldExample: 'A 1N4148 diode in a logic gate circuit. Or catching voltage spikes across relay coils.',
    pinExplanations: {
      anode: 'Positive lead. Current enters here.',
      cathode: 'Negative lead (has a band/stripe). Current exits here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Two Modes' },
      {
        type: 'ul',
        items: [
          'Forward bias (anode + higher than cathode −): Conducts at ~0.65V. Acts like tiny resistor (a few ohms).',
          'Reverse bias (anode + lower than cathode −): Blocks all current except tiny leakage (<1µA).',
        ],
      },
      { type: 'h3', text: 'Example: Diode as Catch (Flyback) Protection' },
      {
        type: 'ol',
        items: [
          'Place relay, diode, 12V battery, switch.',
          'Wire relay coil across battery. Add diode in PARALLEL with coil (anode to coil +, cathode to coil −).',
          'Without diode: When you open switch, relay coil induces 1000V spike (destroying transistor). With diode: Spike is caught, clamped to ~1V.',
          'Result: Transistor and circuit protected.',
        ],
      },
      { type: 'h3', text: 'vs Rectifier Diode' },
      {
        type: 'p',
        text: 'Signal diodes switch fast (nanoseconds). Rectifier diodes switch slower but handle more current/voltage. For AC rectification (power supplies), use rectifier. For logic/protection, use signal diode.',
      },
    ],
  },

  rectifier_diode: {
    description: 'Power rectifier diode (1N4007 class). Conducts at ~0.7V. Handles higher current/voltage than signal diodes. Used for AC rectification.',
    summary: 'Rectifier Diode - power rectifier',
    realWorldExample: 'A 1N4007 in full-wave bridge rectifier converting AC wall power to DC. Or protecting motor circuits.',
    pinExplanations: {
      anode: 'Positive lead. Current enters here.',
      cathode: 'Negative lead (has a band). Current exits here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Example: AC to DC Converter (Half-Wave Rectifier)' },
      {
        type: 'ol',
        items: [
          'Place function generator (sine wave, 60Hz, 10V amplitude), rectifier diode, load resistor (1kΩ), capacitor (100µF), scope probe.',
          'Wire: FG + → Diode anode. Diode cathode → 1kΩ resistor → (scope probe here, also capacitor to ground) → Ground. FG − → Ground.',
          'Run. Scope shows input: sine wave oscillating ±10V.',
          'Output: Only positive half-cycles pass through diode. Negative half blocked.',
          'Capacitor smooths output: Instead of pulsing, output becomes steady ~7V DC.',
          'Result: AC power converted to DC suitable for powering circuits.',
        ],
      },
      { type: 'h3', text: 'Why Rectifier Not Signal Diode?' },
      {
        type: 'ul',
        items: [
          'Signal diode: 0.2A max, designed for switching speed.',
          'Rectifier diode: 1A+ max, designed for sustained current flow.',
          'Power supplies need sustained current → use rectifier.',
        ],
      },
    ],
  },

  zener_diode: {
    description: 'Voltage regulator diode. In reverse bias, conducts at a specific Zener voltage, clamping voltage to that level. Used for voltage regulation.',
    summary: 'Zener Diode - voltage regulator',
    realWorldExample: 'A 5.1V Zener regulating 12V supply down to 5V. Or protecting circuits from overvoltage.',
    pinExplanations: {
      anode: 'Positive lead.',
      cathode: 'Negative lead (band). Connected to lower voltage (usually Ground).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Zener Principle' },
      {
        type: 'p',
        text: 'Unlike normal diodes (forward conducts, reverse blocks), Zener diodes are designed to conduct when reverse-biased at a specific voltage (Zener voltage Vz). This clamps voltage at Vz.',
      },
      { type: 'h3', text: 'Example: 12V to 5V Regulator' },
      {
        type: 'ol',
        items: [
          'Place 12V battery, 220Ω series resistor, 5.1V Zener diode, 1kΩ load resistor, voltmeter across load.',
          'Wire: Battery + (12V) → 220Ω resistor → (Zener cathode here, load resistor here in parallel) → Ground. Battery − → Ground.',
          'Run. Voltmeter shows ~5.1V across load.',
          'Without Zener: Full 12V appears across load, destroying it.',
          'With Zener: Zener conducts reverse current, clamping voltage to 5.1V. Load sees safe voltage.',
        ],
      },
      {
        type: 'warn',
        text: 'Zener MUST be reverse-biased to regulate. Cathode (stripe) goes to lower voltage. If reversed, it acts like normal diode (conducts only forward, doesn\'t regulate).',
      },
      {
        type: 'tip',
        text: 'Zener voltage options: 3.3V, 5.1V, 9.1V, 12V, 15V, 18V, 20V. Choose based on desired output voltage.',
      },
    ],
  },

  // ============================================================================
  // SEMICONDUCTORS - TRANSISTORS (4 components)
  // ============================================================================

  npn_bjt: {
    description: 'NPN Bipolar Junction Transistor. Small base current controls larger collector current. Acts as switch or amplifier.',
    summary: 'NPN BJT - transistor amplifier/switch',
    realWorldExample: 'A BC547 driving an LED from microcontroller pin. Or amplifying weak audio signal.',
    pinExplanations: {
      base: 'Input control terminal. Small current here controls output.',
      collector: 'Output terminal (high voltage side). Current comes in here.',
      emitter: 'Output terminal (low voltage side). Current comes out here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Three Terminals & Their Roles' },
      {
        type: 'table',
        headers: ['Terminal', 'Role', 'Typical Use'],
        rows: [
          ['Base (B)', 'Control input. Small current here controls collector current.', 'Connected to microcontroller pin or logic signal.'],
          ['Collector (C)', 'High-voltage output input. Current enters here from supply.', 'Connected to power supply or component to control.'],
          ['Emitter (E)', 'Low-voltage output exit. Current flows out to Ground.', 'Connected to Ground (0V).'],
        ],
      },
      { type: 'h3', text: 'Understanding β (Current Gain)' },
      {
        type: 'p',
        text: 'If you inject 1mA at base, 100mA flows from collector to emitter (assuming β=100). This is current amplification: Ic = β × Ib.',
      },
      { type: 'h3', text: 'Example: Microcontroller Driving Strong LED' },
      {
        type: 'ol',
        items: [
          'Problem: Microcontroller pin outputs 5V but only 25mA. LED needs 100mA. Solution: Use NPN transistor as amplifier.',
          'Setup: Micro output → 10kΩ base resistor → Transistor base. Transistor collector → 100 LED + resistor → Transistor emitter → Ground. 5V supply to LED string + resistor.',
          'When microcontroller pin = HIGH (5V): 0.5mA flows at base. Transistor amplifies: 0.5mA × 100 = 50mA at collector. LED string lights up.',
          'When microcontroller pin = LOW (0V): No base current. Transistor off, no collector current, LED off.',
          'Result: Microcontroller safely controls 50mA load through transistor.',
        ],
      },
      { type: 'h3', text: 'Two Operating Regions' },
      {
        type: 'ul',
        items: [
          'Saturation (switch ON): Collector-Emitter voltage drops to ~0.2V. Full current flows. Used for switching.',
          'Active (amplifier): Collector-Emitter voltage between 0.2V and supply voltage. Current proportional to base current. Used for amplification.',
        ],
      },
      {
        type: 'warn',
        text: 'Polarity Critical: If you connect base incorrectly (to emitter instead), transistor won\'t work. Always check pinout diagram.',
      },
    ],
  },

  pnp_bjt: {
    description: 'PNP Bipolar Junction Transistor. Opposite of NPN. Small base current (pulled LOW) controls collector current. Used for high-side switching.',
    summary: 'PNP BJT - high-side switch',
    realWorldExample: 'A PNP transistor on the HIGH side of a motor, switching the motor on/off from Ground signal.',
    pinExplanations: {
      base: 'Input control terminal.',
      emitter: 'Output HIGH side (connected to +supply).',
      collector: 'Output LOW side (connected to load, then to Ground).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'PNP vs NPN' },
      {
        type: 'table',
        headers: ['Feature', 'NPN', 'PNP'],
        rows: [
          ['Base pulls to', 'HIGH (+5V) to turn ON', 'LOW (Ground) to turn ON'],
          ['Emitter connects to', 'Ground (0V)', '+Supply voltage'],
          ['Collector connects to', '+Supply', 'Ground (through load)'],
          ['Best for', 'Low-side switching', 'High-side switching'],
        ],
      },
      { type: 'h3', text: 'Example: High-Side Motor Control' },
      {
        type: 'ol',
        items: [
          'Problem: Need to control motor from microcontroller, but motor must connect to +12V HIGH side, not Ground.',
          'Solution: Use PNP on the HIGH side.',
          'Wire: 12V supply → Motor → PNP collector. PNP emitter → 12V. PNP base → 10kΩ resistor → Microcontroller output.',
          'When µC output = LOW (0V): Base is pulled LOW, PNP turns ON, motor gets 12V.',
          'When µC output = HIGH (5V): Base current reduced, PNP turns OFF, motor off.',
          'Result: Microcontroller safely controls 12V motor from LOW-side signal.',
        ],
      },
      {
        type: 'tip',
        text: 'PNP less common than NPN in hobby projects, but essential for high-side switching (controlling the + rail).',
      },
    ],
  },

  n_mosfet: {
    description: 'N-Channel MOSFET. Gate voltage controls drain current. Lower gate voltage threshold than BJT. Used for high-current switching.',
    summary: 'N-MOSFET - low-side switch',
    realWorldExample: 'An IRF540N MOSFET driving a 5A motor load from a logic signal.',
    pinExplanations: {
      gate: 'Control input. Voltage here controls drain current.',
      drain: 'Output HIGH side. Current comes in here.',
      source: 'Output LOW side (usually Ground). Current comes out here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'MOSFET Advantage Over BJT' },
      {
        type: 'ul',
        items: [
          'BJT: Needs base current (1-10mA) to control collector current. Slower switching.',
          'MOSFET: Needs almost no gate current (microamps). Can switch very fast (nanoseconds).',
          'Result: MOSFET better for high-power, high-frequency circuits.',
        ],
      },
      { type: 'h3', text: 'Threshold Voltage' },
      {
        type: 'p',
        text: 'N-MOSFET turns ON when gate voltage > threshold (typically 2V-5V). No gate current needed; MOSFET either ON (Rds_on ~milliohms) or OFF (infinite resistance).',
      },
      { type: 'h3', text: 'Example: 5A Motor Driver' },
      {
        type: 'ol',
        items: [
          'Place 12V battery, motor (5A stall current), N-MOSFET, 10kΩ pull-down resistor on gate, microcontroller output.',
          'Wire: 12V → Motor → MOSFET drain. MOSFET source → Ground. Gate → 10kΩ to Ground, signal from µC.',
          'When µC output = HIGH (5V): MOSFET gate = 5V, MOSFET ON, motor runs.',
          'When µC output = LOW (0V): MOSFET gate = 0V, MOSFET OFF, motor stops.',
          'Current draw at µC: Nearly zero (MOSFET gate draws no DC current). Can drive from any logic output.',
        ],
      },
      {
        type: 'warn',
        text: 'Without pull-down resistor on gate: If µC pin floats, gate voltage undefined, MOSFET behavior random. Always tie gate LOW when not driving.',
      },
      {
        type: 'tip',
        text: 'For fast switching and low loss, N-MOSFET is preferred for low-side switching (connecting load to Ground).',
      },
    ],
  },

  p_mosfet: {
    description: 'P-Channel MOSFET. Gate voltage (pulled LOW) controls drain current. Used for high-side switching where +supply must be controlled.',
    summary: 'P-MOSFET - high-side switch',
    realWorldExample: 'A P-MOSFET on +12V rail controlling power to subsystem.',
    pinExplanations: {
      gate: 'Control input. LOW (or below source) turns ON.',
      source: 'Output HIGH side (usually +supply). Current comes in here.',
      drain: 'Output LOW side. Current comes out here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'P-MOSFET Behavior' },
      {
        type: 'p',
        text: 'Opposite of N-MOSFET: Gate pulled LOW (toward source or more negative) turns ON. Gate pulled HIGH (toward drain or more positive) turns OFF.',
      },
      { type: 'h3', text: 'Example: Power Supply Control' },
      {
        type: 'ol',
        items: [
          'Need to control 12V rail to subsystem (like an external radio module).',
          'Wire: 12V supply → P-MOSFET source. P-MOSFET drain → subsystem → Ground. Gate → 10kΩ to 12V, signal from µC.',
          'When µC output = LOW (0V): Gate = 0V, below source (12V), MOSFET ON, subsystem powered.',
          'When µC output = HIGH (5V): Gate = 5V, still below source (12V), MOSFET ON.',
          'To turn OFF, need gate ≥ source (12V). Add extra high-voltage driver or use different topology.',
        ],
      },
      {
        type: 'tip',
        text: 'P-MOSFET high-side switching is trickier than N-MOSFET low-side. Only use when absolutely necessary. For most projects, N-MOSFET + low-side works fine.',
      },
    ],
  },

  // ============================================================================
  // SEMICONDUCTORS - OP-AMP & LOGIC (2 components)
  // ============================================================================

  op_amp: {
    description: 'Operational Amplifier. High-gain amplifier with differential inputs. Building block for analog circuits: filters, amplifiers, comparators.',
    summary: 'Op-Amp - analog amplifier',
    realWorldExample: 'A TL072 audio preamplifier. Or a comparator detecting when sensor voltage exceeds threshold.',
    pinExplanations: {
      in_pos: 'Non-inverting input (+). Output increases when this voltage is higher.',
      in_neg: 'Inverting input (−). Output decreases when this voltage is higher.',
      vcc: 'Positive power supply (usually +5V to +15V).',
      vee: 'Negative power supply (usually −15V or Ground).',
      out: 'Output. Voltage here depends on input difference.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Basic Principle' },
      {
        type: 'p',
        text: 'Op-amp compares two inputs: Output = Gain × (V+ − V−). Without feedback, gain is huge (100,000+), so output saturates to +supply or −supply. With feedback (resistors), you control gain and behavior.',
      },
      { type: 'h3', text: 'Example: Voltage Comparator' },
      {
        type: 'ol',
        items: [
          'Want to detect when sensor voltage exceeds 2.5V threshold.',
          'Wire: Sensor → V+ input. 2.5V reference → V− input (use voltage divider: 5V battery with 10k+10k resistors). +5V to Vcc, Ground to Vee. Output to LED + resistor → Ground.',
          'When sensor > 2.5V: Output swings to +5V, LED lights.',
          'When sensor < 2.5V: Output swings to Ground (0V), LED off.',
          'No external resistors needed: open-loop comparator (simple but sensitive).',
        ],
      },
      { type: 'h3', text: 'Comparator vs Amplifier' },
      {
        type: 'ul',
        items: [
          'Comparator (open-loop): Output is binary HIGH or LOW. Good for threshold detection.',
          'Amplifier (with feedback): Output proportional to input. Good for precision analog circuits.',
        ],
      },
      {
        type: 'tip',
        text: 'Op-amps are incredibly versatile: summers, integrators, differentiators, filters, oscillators. Learning one op-amp circuit type teaches you a tool for many problems.',
      },
    ],
  },

  logic_gate: {
    description: 'Digital logic gate (AND, OR, NOT, NAND, NOR, XOR). Processes binary inputs (HIGH/LOW) and outputs binary result. Building block for digital circuits.',
    summary: 'Logic Gate - digital logic',
    realWorldExample: 'An AND gate controlling LED: LED only lights when BOTH button A AND button B are pressed. Or alarm circuit: alarm triggers if (motion detected) AND (armed).',
    pinExplanations: {
      in_a: 'Input A. HIGH=5V (true), LOW=0V (false).',
      in_b: 'Input B (optional for single-input gates like NOT).',
      out: 'Output. HIGH if logic condition met, LOW otherwise.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Logic Gate Truth Tables' },
      {
        type: 'table',
        headers: ['A', 'B', 'AND', 'OR', 'NAND', 'NOR', 'XOR'],
        rows: [
          ['0', '0', '0', '0', '1', '1', '0'],
          ['0', '1', '0', '1', '1', '0', '1'],
          ['1', '0', '0', '1', '1', '0', '1'],
          ['1', '1', '1', '1', '0', '0', '0'],
        ],
      },
      { type: 'h3', text: 'Example: AND Gate - LED Only with Both Buttons' },
      {
        type: 'ol',
        items: [
          'Want: LED only lights when BOTH button A pressed AND button B pressed.',
          'Wire: Button A → AND gate input A. Button B → AND gate input B. Gate output → LED + resistor → Ground. +5V to gate power.',
          'Test: Press only A: output LOW, LED off. Press only B: output LOW, LED off. Press both A and B: output HIGH, LED lights.',
          'Result: Safe alarm - must press two buttons (or sensors activate) simultaneously to trigger.',
        ],
      },
      { type: 'h3', text: 'Common Gates' },
      {
        type: 'ul',
        items: [
          'AND: Output HIGH only if ALL inputs HIGH. Use for "all conditions must be true".',
          'OR: Output HIGH if ANY input HIGH. Use for "any condition triggers".',
          'NOT: Inverts input. HIGH→LOW, LOW→HIGH. Use for "active LOW" logic.',
          'NAND/NOR: Inverted AND/OR. Very common in real chips (fewer transistors).',
          'XOR: Output HIGH if inputs different. Use for binary addition, comparators.',
        ],
      },
      {
        type: 'tip',
        text: 'All logic built from NOT, AND, OR gates. Everything else (flip-flops, multiplexers, microprocessors) stacks on top of these fundamentals.',
      },
    ],
  },

  // ============================================================================
  // ELECTROMECHANICAL (3 components)
  // ============================================================================

  dc_motor: {
    description: 'Permanent-magnet DC motor. Current in armature produces magnetic field rotating against permanent magnets. Stalls under load with high current.',
    summary: 'DC Motor - electromechanical drive',
    realWorldExample: 'A 6V hobby motor spinning a robot wheel. Or a motor in a toy car.',
    pinExplanations: {
      pos: 'Positive terminal (+). Current enters here.',
      neg: 'Negative terminal (−). Current exits here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Motor Basics' },
      {
        type: 'table',
        headers: ['Property', 'What It Means'],
        rows: [
          ['Nominal Voltage', 'Rated voltage (6V, 12V, 24V). Motor designed for this. Below: slow. Above: overheat.'],
          ['Armature R', 'Internal resistance. 4Ω means 1A at 4V stall current.'],
          ['Back-EMF (Ke)', 'As motor spins, it generates back voltage opposing supply. Ke = back-EMF / speed.'],
          ['Load Torque', 'External load resisting rotation. 0 = no load (free spin), 10mN·m = moderate load.'],
          ['Max Current', 'Stall current rating. Exceeding causes heat/damage.'],
        ],
      },
      { type: 'h3', text: 'Example: Simple Motor Speed Control' },
      {
        type: 'ol',
        items: [
          'Place 6V battery, 100Ω current-limiting resistor, DC motor, ammeter (measure motor current).',
          'Wire: Battery + → Resistor → Ammeter → Motor + → Motor − → Ground. Battery − → Ground.',
          'Run. Motor starts spinning (if no load). Ammeter shows ~50mA.',
          'Add load (increase Load Torque property). Motor slows down. Current increases.',
          'Maximum load: Stall current (1.5A typical). Motor stops, draws stall current, may overheat.',
        ],
      },
      { type: 'h3', text: 'Speed Control vs Torque Control' },
      {
        type: 'ul',
        items: [
          'Speed: Determined by voltage. 6V = fast. 3V = half speed. 0V = stopped.',
          'Torque: Determined by current. More current = more push (up to motor limit). Stall = maximum torque but no motion.',
        ],
      },
      {
        type: 'warn',
        text: 'Stall danger: If motor mechanically blocked (wedged wheel), it stalls, draws huge current, overheats in seconds. Add current limiting resistor or current sensor for safety.',
      },
      {
        type: 'tip',
        text: 'For PWM speed control from microcontroller: Use N-MOSFET to switch motor on/off rapidly (10kHz). Duty cycle determines average voltage, controlling speed.',
      },
    ],
  },

  relay: {
    description: 'Electromechanical relay with coil and SPDT contacts. Small coil current opens/closes high-power contacts. Provides electrical isolation.',
    summary: 'SPDT Relay - electromagnetic switch',
    realWorldExample: 'A 5V relay coil switching 120VAC mains power to a heater. Or isolation between low-voltage logic and high-voltage load.',
    pinExplanations: {
      coil_a: 'Coil positive terminal.',
      coil_b: 'Coil negative terminal (usually Ground).',
      no: 'Normally-Open contact. Open when coil de-energized, closes when energized.',
      com: 'Common terminal. Connects to NO or NC depending on coil state.',
      nc: 'Normally-Closed contact. Closed when de-energized, opens when energized.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Two Circuits: Control & Load' },
      {
        type: 'p',
        text: 'Relay has TWO independent circuits: (1) Control circuit (coil): Low power (5V, 100mA). (2) Load circuit (contacts): High power (120V, 10A). Coil energizing mechanically switches contacts.',
      },
      { type: 'h3', text: 'Example: Microcontroller Switching Heater' },
      {
        type: 'ol',
        items: [
          'Control circuit: 5V battery, microcontroller output pin, 1kΩ resistor, relay coil.',
          'Wire coil: µC pin (initially LOW) → 1kΩ resistor → Relay coil A. Relay coil B → Ground.',
          'Load circuit (high-voltage): 120V AC power → Relay NO contact → Heater 2kW → back to 120V AC neutral.',
          'When µC pin goes HIGH: 5mA coil current → relay contacts close → heater turns ON.',
          'When µC pin goes LOW: Coil de-energizes → contacts open → heater turns OFF.',
          'Result: 5V microcontroller safely controls 120V 2kW heater. Complete isolation between circuits.',
        ],
      },
      { type: 'h3', text: 'Normally-Open (NO) vs Normally-Closed (NC)' },
      {
        type: 'ul',
        items: [
          'NO (Normally-Open): Default open. Closes when coil energized. Use for turning things ON.',
          'NC (Normally-Closed): Default closed. Opens when coil energized. Use for safety shutoffs.',
        ],
      },
      {
        type: 'warn',
        text: 'Important: Coil needs fly-back diode protection. When you de-energize coil, the magnetic field collapses, inducing 1000V+ spike. Diode cathode to coil +, anode to coil − clamps spike.',
      },
      {
        type: 'tip',
        text: 'Relays provide electrical isolation: control circuit and load circuit have no direct connection (only magnetic coupling). Essential for safety (low-voltage logic safely controlling high-voltage loads).',
      },
    ],
  },

  buzzer: {
    description: 'Active DC buzzer. Emits tone when powered above minimum voltage. Simple on/off device (unlike speaker, which needs audio signal).',
    summary: 'Buzzer - audio output',
    realWorldExample: 'A 5V buzzer in a microcontroller alarm. Or a beeper in an oven timer.',
    pinExplanations: {
      pos: 'Positive terminal (+).',
      neg: 'Negative terminal (−, usually Ground).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Buzzer Properties' },
      {
        type: 'table',
        headers: ['Property', 'Meaning'],
        rows: [
          ['Turn-On Voltage', 'Minimum voltage needed to emit sound. 2V = threshold.'],
          ['Max Voltage', 'Maximum safe voltage. 12V buzzer above 12V: overheat/fail.'],
          ['Tone Frequency', 'Pitch of beep (Hz). 2400Hz = medium beep. 400Hz = low beep.'],
        ],
      },
      { type: 'h3', text: 'Example: Microcontroller Alarm' },
      {
        type: 'ol',
        items: [
          'Place 5V battery, N-MOSFET, buzzer, 10kΩ pull-down resistor on gate.',
          'Wire: 5V → Buzzer + → MOSFET drain. MOSFET source → Ground. Gate → 10kΩ to Ground, µC output.',
          'When µC pin HIGH (5V): MOSFET ON, buzzer gets 5V, beeps.',
          'When µC pin LOW (0V): MOSFET OFF, buzzer off, silent.',
          'Control: µC can pulse gate at audio frequency to vary tone, or simple on/off for simple beep.',
        ],
      },
      {
        type: 'warn',
        text: 'Buzzer polarity matters. If reversed, no sound (and might fail if AC). Always check + and −.',
      },
      {
        type: 'tip',
        text: 'For beeping pattern (long beep, pause, short beep), use microcontroller to pulse the MOSFET gate on/off timing.',
      },
    ],
  },

  // ============================================================================
  // MICROCONTROLLERS (2 components) - BASIC SECTION
  // ============================================================================

  rv32i_mcu: {
    description: 'RISC-V 32-bit microcontroller (RV32I). Open-source CPU architecture. 8 GPIO pins, PWM, ADC, timer, interrupt, UART, brown-out.',
    summary: 'RV32I MCU - RISC-V processor',
    realWorldExample: 'A RISC-V MCU reading a temperature sensor and blinking an LED based on temperature.',
    pinExplanations: {
      vcc: 'Power supply (+3.3V to +6.0V). Typically +5V.',
      gnd: 'Ground (0V). Connect here.',
      a0: 'Analog input 0 (ADC). Measures 0-5V analog signals.',
      a1: 'Analog input 1 (ADC).',
      rx: 'Serial receive (UART). Connects to external device TX.',
      tx: 'Serial transmit (UART). Connects to external device RX.',
      p0: 'GPIO 0. Digital input or output.',
      p1: 'GPIO 1.',
      p2: 'GPIO 2 (PWM capable).',
      p3: 'GPIO 3 (PWM capable).',
      p4: 'GPIO 4 (interrupt capable).',
      p5: 'GPIO 5.',
      p6: 'GPIO 6.',
      p7: 'GPIO 7.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Basic Setup' },
      {
        type: 'ol',
        items: [
          'Connect +5V battery to VCC pin. Connect Ground to GND pin. (Without power, MCU is dead.)',
          'All other pins (GPIO, ADC, UART) are now available for use.',
          'Program the MCU using Code tab in simulator. Write assembly language.',
          'Press Run. Simulation executes your code.',
        ],
      },
      { type: 'h3', text: 'GPIO: Digital Input/Output' },
      {
        type: 'p',
        text: 'GPIO pins can read (input) or write (output) digital signals (HIGH=5V or LOW=0V). Use P0-P7 for simple digital logic.',
      },
      { type: 'h3', text: 'ADC: Analog Input' },
      {
        type: 'p',
        text: 'ADC0, ADC1 convert analog voltages (0-5V) to 10-bit digital values (0-1023). Use for reading sensors: temperature, light, potentiometer.',
      },
      { type: 'h3', text: 'PWM: Pulse Width Modulation' },
      {
        type: 'p',
        text: 'P2 and P3 output PWM: rapid on/off pulses at fixed frequency, variable duty cycle (0-100%). Use for motor speed control, LED brightness.',
      },
      { type: 'h3', text: 'UART: Serial Communication' },
      {
        type: 'p',
        text: 'RX and TX pins communicate serially with computer or other devices. 9600 baud standard. Use for debugging, sending sensor data.',
      },
      { type: 'example', exampleId: 'rv32i_led_example', description: 'RV32I: Toggle LED every 1 second' },
    ],
  },

  mcs51_mcu: {
    description: '8051 8-bit microcontroller (MCS51). Classic CISC architecture. 8 GPIO pins (Port 1), PWM, ADC, timer, interrupt, UART, brown-out.',
    summary: 'MCS51 MCU - 8051 processor',
    realWorldExample: 'An 8051 MCU in an industrial controller. Or legacy embedded system.',
    pinExplanations: {
      vcc: 'Power supply (+3.3V to +6.0V). Typically +5V.',
      gnd: 'Ground (0V).',
      a0: 'ADC0 analog input.',
      a1: 'ADC1 analog input.',
      rx: 'UART receive (RX).',
      tx: 'UART transmit (TX).',
      p0: 'P1.0 GPIO port 1 bit 0.',
      p1: 'P1.1 GPIO port 1 bit 1.',
      p2: 'P1.2 (PWM0) GPIO with PWM capability.',
      p3: 'P1.3 (PWM1) GPIO with PWM capability.',
      p4: 'P1.4 (INT0) GPIO with interrupt capability.',
      p5: 'P1.5 GPIO.',
      p6: 'P1.6 GPIO.',
      p7: 'P1.7 GPIO.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Basic Setup (Same as RV32I)' },
      {
        type: 'ol',
        items: [
          'Connect +5V to VCC, Ground to GND.',
          'Use P1.0-P1.7 for GPIO, ADC0/ADC1 for analog, RX/TX for UART.',
          'Program in Code tab with 8051 assembly language.',
          'Run simulation.',
        ],
      },
      { type: 'p', text: 'The 8051 and RV32I behave identically in this simulator—both have 8 GPIO, PWM, ADC, UART. The difference is programming language (8051 asm vs RISC-V asm).' },
    ],
  },

  // ============================================================================
  // INSTRUMENTS (3 components)
  // ============================================================================

  voltmeter: {
    description: 'High-impedance (10 MΩ) voltmeter. Measures potential difference between + and − terminals. Minimal current draw (doesn\'t disturb circuit).',
    summary: 'Voltmeter - voltage measurement',
    realWorldExample: 'A multimeter set to DC voltage, measuring 5V across a resistor.',
    pinExplanations: {
      pos: 'Positive terminal. Higher voltage point.',
      neg: 'Negative terminal (usually Ground). Lower voltage point.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'How to Use Voltmeter' },
      {
        type: 'ol',
        items: [
          'Place voltmeter on schematic.',
          'Connect + terminal to point you want to measure (e.g., resistor top).',
          'Connect − terminal to Ground or reference point (usually Ground).',
          'Run simulation. Voltmeter displays voltage between + and −.',
        ],
      },
      { type: 'h3', text: 'Example: Measuring LED Voltage Drop' },
      {
        type: 'ol',
        items: [
          'Build LED circuit: Battery (5V) → Resistor (1k) → LED → Ground.',
          'Place voltmeter across LED (+ on LED anode, − on LED cathode).',
          'Run. Voltmeter shows ~2.0V (LED voltage drop for red LED).',
          'Place second voltmeter across resistor. Shows ~3.0V.',
          'Verify: 2.0V + 3.0V = 5.0V total. Math checks out!',
        ],
      },
      {
        type: 'tip',
        text: 'Voltmeter draws no current (10 MΩ impedance = open circuit). Connect it anywhere without affecting circuit. This is why it\'s safe to probe live circuits.',
      },
    ],
  },

  ammeter: {
    description: 'Low-burden (10 mΩ) ammeter. Measures current flowing from + to −. Must be in SERIES with current path (not parallel like voltmeter).',
    summary: 'Ammeter - current measurement',
    realWorldExample: 'An in-line ammeter measuring LED current (should be ~15mA for healthy LED).',
    pinExplanations: {
      pos: 'Positive terminal. Current comes in here.',
      neg: 'Negative terminal. Current comes out here.',
    },
    wiringInstructions: [
      { type: 'h3', text: 'Critical: SERIES Connection' },
      {
        type: 'p',
        text: 'Unlike voltmeter (parallel), ammeter MUST be in SERIES. Break the wire, insert ammeter in between. Current flows through ammeter to measurement.',
      },
      { type: 'h3', text: 'Example: Measuring LED Current' },
      {
        type: 'ol',
        items: [
          'Build LED circuit: Battery (5V) → 220Ω resistor → LED → Ground.',
          'Insert ammeter BETWEEN resistor and LED (break that wire, ammeter connects the break).',
          'Run. Ammeter shows ~14mA (expected current).',
          'Verify math: (5V − 2V LED drop) / 220Ω ≈ 13.6mA. Close enough!',
        ],
      },
      {
        type: 'warn',
        text: 'Common mistake: Connecting ammeter in parallel (from LED to Ground directly). This creates a short circuit, kills ammeter. Always insert ammeter IN SERIES with the current path.',
      },
      {
        type: 'tip',
        text: 'If you accidentally connect ammeter wrong (parallel), simulator shows error. Remove it and reconnect in series. No permanent damage in simulator.',
      },
    ],
  },

  scope_probe: {
    description: 'Oscilloscope voltage probe. Displays signal on oscilloscope in bottom dock. Can record on 4 channels (1-4), color-coded.',
    summary: 'Scope Probe - signal viewer',
    realWorldExample: 'A scope probe on microcontroller PWM output showing frequency, duty cycle, timing.',
    pinExplanations: {
      in: 'Input. Connect to point you want to monitor (references Ground automatically).',
    },
    wiringInstructions: [
      { type: 'h3', text: 'How to Use Scope' },
      {
        type: 'ol',
        items: [
          'Place scope probe. Set Channel property (1, 2, 3, or 4).',
          'Connect IN pin to signal you want to view.',
          'Open Scope tab in bottom dock.',
          'Run simulation. Waveform appears on scope in real-time.',
        ],
      },
      { type: 'h3', text: 'Example: Monitor PWM Signal' },
      {
        type: 'ol',
        items: [
          'Build circuit: Microcontroller P2/PWM0 → scope probe.',
          'Program MCU to output 1kHz PWM, 50% duty cycle.',
          'Open Scope tab. Run simulation.',
          'See: Square wave oscillating 0V-5V, 1000 cycles per second, 50% on-time.',
          'Adjust PWM duty cycle in code. Scope updates live (more time high = more time low).',
        ],
      },
      { type: 'h3', text: 'Scope Features' },
      {
        type: 'ul',
        items: [
          'Channels: 4 independent probes (CH1-CH4), different colors.',
          'Vertical: Volts/division (how many volts per vertical grid square). Auto-scales to signal.',
          'Horizontal: Time/division. Can zoom in to see fast signals.',
          'Measurements: Displays frequency, peak, average. Auto-measured.',
        ],
      },
      {
        type: 'tip',
        text: 'Scope probe draws negligible current (high impedance). Connect it anywhere without affecting circuit, like voltmeter.',
      },
    ],
  },
};

// Export combined record for type checking
export const PARTS_DOCS_COMPLETE = COMPLETE_PARTS_DOCS as Record<string, PartDoc>;
