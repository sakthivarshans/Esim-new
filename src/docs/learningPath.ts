import type { ContentBlock, DocsPage } from './types';

/**
 * LEARNING PATH: "Zero to Embedded Systems"
 * 12 progressively structured lessons for complete beginners
 */

export const LEARNING_PATH_PAGES: DocsPage[] = [
  // ============================================================================
  // LESSON 1: Your First Circuit - What is Voltage?
  // ============================================================================
  {
    id: 'lesson_01_first_circuit',
    title: 'Lesson 1: Your First Circuit - Understanding Voltage',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['voltage', 'battery', 'circuit', 'ground', 'beginner', 'first'],
    content: [
      { type: 'h1', text: 'Lesson 1: Your First Circuit' },
      { type: 'h2', text: 'What You\'ll Learn' },
      {
        type: 'ul',
        items: [
          'What voltage is and how batteries work',
          'What ground means',
          'How to build your first circuit',
          'How to measure voltage with a voltmeter',
        ],
      },
      { type: 'h2', text: 'Concept: Voltage' },
      {
        type: 'p',
        text: 'Voltage is electrical "pressure." Think of it like water pressure in pipes. A 5V battery pushes 5 volts of "pressure."',
      },
      {
        type: 'p',
        text: 'Voltage is always measured BETWEEN two points. Example: "5V battery" means +5V compared to Ground (0V). The difference is 5V.',
      },
      { type: 'h2', text: 'What is Ground?' },
      {
        type: 'p',
        text: 'Ground is the reference point (0V). Every voltage is measured relative to ground. Think of it like sea level for altitude—you measure height FROM sea level.',
      },
      { type: 'h2', text: 'Build Your First Circuit (5 minutes)' },
      {
        type: 'ol',
        items: [
          'Open VoltBench simulator.',
          'From Parts menu → Sources & Ground, place a **Battery** (5V).',
          'From same menu, place a **Ground** component.',
          'Draw a wire from Battery + terminal.',
          'Draw a wire from Battery − terminal to Ground pin.',
          'Add a Voltmeter: Parts → Instruments → Voltmeter.',
          'Connect Voltmeter + to Battery + terminal.',
          'Connect Voltmeter − to Ground.',
          'Press **Run** button.',
          'Voltmeter shows: 5.0V. This is your first circuit working!',
        ],
      },
      { type: 'h2', text: 'What You\'re Seeing' },
      {
        type: 'p',
        text: 'Battery provides 5V. Ground is the reference (0V). Voltmeter measures from +5V down to 0V = 5V difference. Perfect!',
      },
      { type: 'h2', text: 'Quiz Yourself' },
      {
        type: 'tryIt',
        title: 'Question 1',
        description: 'If a 12V battery is connected to Ground, what voltage appears at the + terminal?',
        expectedResult: '12V (the difference between 12V and 0V Ground)',
      },
      {
        type: 'tryIt',
        title: 'Question 2',
        description: 'What happens if you forget to add Ground to your circuit?',
        expectedResult: 'Simulator error: "has no ground reference." Every circuit needs ground.',
      },
      { type: 'h2', text: 'Next Lesson' },
      { type: 'p', text: 'Now that you understand voltage, let\'s add resistance and discover Ohm\'s Law.' },
    ],
  },

  // ============================================================================
  // LESSON 2: Ohm's Law - Voltage, Current, Resistance
  // ============================================================================
  {
    id: 'lesson_02_ohms_law',
    title: 'Lesson 2: Ohm\'s Law - V = I × R',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['ohms law', 'current', 'resistance', 'voltage', 'math'],
    content: [
      { type: 'h1', text: 'Lesson 2: Ohm\'s Law' },
      { type: 'h2', text: 'What You\'ll Learn' },
      {
        type: 'ul',
        items: [
          'What current is (flow of charge)',
          'What resistance is (opposition to flow)',
          'Ohm\'s Law: V = I × R',
          'How to calculate and measure current',
        ],
      },
      { type: 'h2', text: 'The Three Quantities' },
      {
        type: 'table',
        headers: ['Quantity', 'Symbol', 'Unit', 'What It Means'],
        rows: [
          ['Voltage', 'V', 'Volts (V)', 'Electrical pressure. Push that moves current.'],
          ['Current', 'I', 'Amps (A)', 'Flow rate of charge. How much flows per second.'],
          ['Resistance', 'R', 'Ohms (Ω)', 'Opposition to current flow. How much resistance blocks current.'],
        ],
      },
      { type: 'h2', text: 'Ohm\'s Law' },
      {
        type: 'p',
        text: 'The fundamental equation: **V = I × R**',
      },
      {
        type: 'p',
        text: 'If you know any two, you can calculate the third:',
      },
      {
        type: 'ul',
        items: [
          'V = I × R (solve for voltage)',
          'I = V / R (solve for current)',
          'R = V / I (solve for resistance)',
        ],
      },
      { type: 'h2', text: 'Real Example: LED Circuit' },
      {
        type: 'p',
        text: 'You want 15mA through a red LED from 5V battery.',
      },
      {
        type: 'ol',
        items: [
          'Available voltage: 5V',
          'LED voltage drop: 2V',
          'Voltage across resistor: 5V − 2V = 3V',
          'Desired current: 15mA = 0.015A',
          'Calculate resistor: R = V / I = 3V / 0.015A = **200Ω**',
          'Use nearest standard: **220Ω resistor**',
          'Actual current: 3V / 220Ω = 13.6mA ≈ 15mA. Good!',
        ],
      },
      { type: 'h2', text: 'Build & Verify (10 minutes)' },
      {
        type: 'ol',
        items: [
          'Build: Battery (5V) → 220Ω Resistor → Red LED → Ground.',
          'Add Ammeter in SERIES between resistor and LED (break that wire, insert ammeter).',
          'Add Voltmeter across resistor.',
          'Add another Voltmeter across LED.',
          'Run. Write down all three readings:',
          'Ammeter (current): ~14mA',
          'Resistor voltage: ~3V',
          'LED voltage: ~2V',
          'Verify math: 3V + 2V = 5V ✓',
          'Verify Ohm\'s law: I = V / R = 3V / 220Ω = 13.6mA ≈ 14mA ✓',
        ],
      },
      { type: 'h2', text: 'Key Insight' },
      {
        type: 'p',
        text: 'The resistor is the ONLY thing controlling LED current. Without it, LED would draw unlimited current and burn. This is why every LED needs a series resistor.',
      },
      { type: 'h2', text: 'Quiz' },
      {
        type: 'tryIt',
        title: 'Problem 1',
        description: 'A 10Ω resistor has 5V across it. How much current flows?',
        expectedResult: 'I = V / R = 5V / 10Ω = 0.5A = 500mA',
      },
      {
        type: 'tryIt',
        title: 'Problem 2',
        description: 'You want 20mA through a resistor from 12V. What resistance do you need?',
        expectedResult: 'R = V / I = 12V / 0.02A = 600Ω. Use 620Ω standard.',
      },
    ],
  },

  // ============================================================================
  // LESSON 3: Your First LED - From Theory to Practice
  // ============================================================================
  {
    id: 'lesson_03_first_led',
    title: 'Lesson 3: Your First LED',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['led', 'light', 'forward voltage', 'series resistor', 'brightness'],
    content: [
      { type: 'h1', text: 'Lesson 3: Your First LED' },
      { type: 'h2', text: 'Objectives' },
      {
        type: 'ul',
        items: [
          'Understand LED polarity and how to identify anode/cathode',
          'Calculate correct resistor for safe LED operation',
          'Build a working LED circuit',
          'Measure voltage and current to verify math',
        ],
      },
      { type: 'h2', text: 'LED Basics' },
      {
        type: 'p',
        text: 'LED = Light-Emitting Diode. Emits light when current flows in correct direction.',
      },
      {
        type: 'table',
        headers: ['Color', 'Forward Voltage', 'Safe Operating Current'],
        rows: [
          ['Red', '~2.0V', '15-20mA'],
          ['Green', '~2.15V', '15-20mA'],
          ['Blue', '~3.1V', '15-20mA'],
          ['White', '~3.2V', '15-20mA'],
        ],
      },
      { type: 'h2', text: 'Identifying Polarity' },
      {
        type: 'ul',
        items: [
          '**Anode (positive leg)**: Longer leg. Connect to + side of circuit.',
          '**Cathode (negative leg)**: Shorter leg. Connect to Ground side.',
          'Visual clue: Look at LED from side. Flat edge indicates cathode (−).',
        ],
      },
      { type: 'h2', text: 'Step-by-Step: Build Red LED Circuit' },
      {
        type: 'ol',
        items: [
          '**Step 1 - Plan:** 5V battery, red LED (2V drop), want 15mA. R = (5V − 2V) / 0.015A = 200Ω. Use 220Ω.',
          '**Step 2 - Place parts:** Battery (5V), 220Ω Resistor, Red LED, Ground, Ammeter, 2× Voltmeter.',
          '**Step 3 - Build circuit:** Battery + → 220Ω → (Ammeter break here) → LED anode → LED cathode → Ground, and Battery − → Ground.',
          '**Step 4 - Add measurements:** Voltmeter 1 across resistor. Voltmeter 2 across LED.',
          '**Step 5 - Run simulation.** LED lights up! Write down:',
          '• Ammeter reading: (should be ~14mA)',
          '• Resistor voltage: (should be ~3V)',
          '• LED voltage: (should be ~2V)',
          '**Step 6 - Verify:**',
          '• Total voltage: 3V + 2V = 5V ✓',
          '• Ohm\'s law: 3V / 220Ω = 13.6mA ≈ 14mA ✓',
          '• LED not too bright, not too dim: Healthy! ✓',
        ],
      },
      { type: 'h2', text: 'What Went Wrong? Troubleshooting' },
      {
        type: 'table',
        headers: ['Problem', 'Cause', 'Fix'],
        rows: [
          ['LED doesn\'t light at all', 'Polarity reversed (anode to −)', 'Flip LED 180°. Anode (long leg) must go to + side.'],
          ['LED very dim', 'Resistor too large', 'Use smaller resistor (try 100Ω if 220Ω too dim).'],
          ['LED very bright (maybe failing)', 'Resistor too small or missing', 'Use larger resistor (try 470Ω) to reduce current below 20mA.'],
          ['LED burned out', 'Too much current, too long', 'Reset simulation, check resistor value. Never exceed 30mA for red LED.'],
        ],
      },
      { type: 'h2', text: 'Key Takeaway' },
      {
        type: 'p',
        text: 'The resistor is the most important component. It limits current, protecting the LED. Without it, LED burns instantly. Always calculate resistor first, before building.',
      },
      { type: 'example', exampleId: 'led_complete', description: 'See: Complete LED circuit with measurements' },
    ],
  },

  // ============================================================================
  // LESSON 4: Series vs Parallel - Building Bigger Circuits
  // ============================================================================
  {
    id: 'lesson_04_series_parallel',
    title: 'Lesson 4: Series vs Parallel Circuits',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['series', 'parallel', 'voltage divider', 'current split', 'circuit topology'],
    content: [
      { type: 'h1', text: 'Lesson 4: Series vs Parallel' },
      { type: 'h2', text: 'What You\'ll Learn' },
      {
        type: 'ul',
        items: [
          'Series: Components in a line. Same current through all.',
          'Parallel: Components side-by-side. Same voltage across all.',
          'When to use each.',
          'How to calculate voltage and current in each topology.',
        ],
      },
      { type: 'h2', text: 'Series Circuits' },
      {
        type: 'p',
        text: '**Definition:** Components connected one after another, forming a single path for current.',
      },
      {
        type: 'table',
        headers: ['Property', 'Series Behavior'],
        rows: [
          ['Current', 'Same current through all components. If 10mA flows through resistor 1, same 10mA flows through resistor 2.'],
          ['Voltage', 'Voltages ADD UP. If resistor 1 has 2V drop, resistor 2 has 3V, total = 5V.'],
          ['Total Resistance', 'Resistances ADD. 100Ω + 200Ω = 300Ω total.'],
          ['Failure', 'If one component fails (open), entire circuit stops.'],
        ],
      },
      { type: 'h2', text: 'Parallel Circuits' },
      {
        type: 'p',
        text: '**Definition:** Components connected side-by-side, all experiencing same voltage.',
      },
      {
        type: 'table',
        headers: ['Property', 'Parallel Behavior'],
        rows: [
          ['Voltage', 'Same voltage across all components. 5V battery means 5V across resistor 1, 5V across resistor 2.'],
          ['Current', 'Currents ADD UP. Total current = sum of all branch currents.'],
          ['Total Resistance', 'Resistances diminish: 1/Rtotal = 1/R1 + 1/R2. Two 1kΩ in parallel = 500Ω.'],
          ['Failure', 'If one branch fails, others keep working (like house lights on different switches).'],
        ],
      },
      { type: 'h2', text: 'Real Examples' },
      {
        type: 'h3',
        text: 'Example 1: Series Voltage Divider',
      },
      {
        type: 'p',
        text: 'Need 2.5V from 5V battery. Use two 1kΩ resistors in series. Output is taken from middle junction.',
      },
      {
        type: 'ol',
        items: [
          'Wire: Battery + (5V) → 1kΩ R1 → (junction = output voltage) → 1kΩ R2 → Ground.',
          'Current through both: I = 5V / (1kΩ + 1kΩ) = 2.5mA.',
          'Voltage at junction = 5V − (2.5mA × 1kΩ) = 2.5V. Perfect!',
        ],
      },
      {
        type: 'h3',
        text: 'Example 2: Parallel LEDs',
      },
      {
        type: 'p',
        text: 'Want to light 3 LEDs from same battery. Use parallel—each LED gets same voltage.',
      },
      {
        type: 'ol',
        items: [
          'Each LED needs: 220Ω resistor (to limit current) + LED, all in parallel across 5V.',
          'Each branch: 5V → 220Ω → LED → Ground. Current per LED: 15mA.',
          'Total current: 15mA × 3 = 45mA from battery.',
          'If one LED fails, other two keep working (or if one resistor open, only that LED off).',
        ],
      },
      { type: 'h2', text: 'Build It' },
      {
        type: 'p',
        text: 'Build both examples in simulator. Add ammeters and voltmeters to verify calculations. How does current split in parallel? How does voltage divide in series?',
      },
    ],
  },

  // ============================================================================
  // LESSONS 5-12 (Abbreviated for Space)
  // ============================================================================

  {
    id: 'lesson_05_capacitors',
    title: 'Lesson 5: Capacitors & Timing',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['capacitor', 'timing', 'RC', 'filtering', 'charging'],
    content: [
      { type: 'h1', text: 'Lesson 5: Capacitors' },
      { type: 'p', text: 'Capacitors store charge. Combined with resistors, they create timing circuits. Time constant τ = R × C.' },
      { type: 'example', exampleId: 'rc_timing', description: 'RC circuit: capacitor charging through resistor' },
    ],
  },

  {
    id: 'lesson_06_transistor_switch',
    title: 'Lesson 6: Transistor Switch',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['transistor', 'bjt', 'switch', 'amplification', 'base current'],
    content: [
      { type: 'h1', text: 'Lesson 6: Transistor Switch' },
      { type: 'p', text: 'Small base current controls large collector current. Use transistor to switch high-power loads from microcontroller pin.' },
      { type: 'example', exampleId: 'transistor_switch', description: 'Transistor amplifying small base current to control motor' },
    ],
  },

  {
    id: 'lesson_07_motors_relays',
    title: 'Lesson 7: Motors & Relays',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['motor', 'relay', 'back-emf', 'flyback diode', 'switching'],
    content: [
      { type: 'h1', text: 'Lesson 7: Motors & Relays' },
      { type: 'p', text: 'Motors convert electrical energy to motion. Relays use electromagnets to switch contacts. Both need protection: flyback diodes.' },
      { type: 'example', exampleId: 'motor_relay', description: 'Motor with flyback diode protection' },
    ],
  },

  {
    id: 'lesson_08_microcontroller_intro',
    title: 'Lesson 8: What is a Microcontroller?',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['mcu', 'microcontroller', 'processor', 'gpio', 'pins'],
    content: [
      { type: 'h1', text: 'Lesson 8: Microcontroller Basics' },
      { type: 'p', text: 'A microcontroller is a tiny computer. It has GPIO pins for digital I/O, ADC for reading sensors, PWM for controlling motors, UART for communication.' },
      { type: 'p', text: 'Think: Battery + Resistor + LED circuit = you control when LED turns on. Microcontroller + same circuit = code controls when LED turns on.' },
      { type: 'example', exampleId: 'mcu_basic', description: 'Microcontroller blinking LED' },
    ],
  },

  {
    id: 'lesson_09_first_program',
    title: 'Lesson 9: Your First Program',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['programming', 'assembly', 'code', 'loop', 'blink'],
    content: [
      { type: 'h1', text: 'Lesson 9: Your First Program' },
      { type: 'p', text: 'Write assembly code to toggle an LED every 1 second. Learn: loops, delays, GPIO control.' },
      { type: 'example', exampleId: 'mcu_blink', description: 'Assembly program: blink LED' },
    ],
  },

  {
    id: 'lesson_10_buttons_input',
    title: 'Lesson 10: Reading Buttons & Input',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['button', 'input', 'pull-up', 'debouncing', 'logic'],
    content: [
      { type: 'h1', text: 'Lesson 10: Reading Buttons' },
      { type: 'p', text: 'GPIO pins can read digital inputs: button pressed (HIGH) or released (LOW). Learn: pull-up resistors, debouncing.' },
      { type: 'example', exampleId: 'button_input', description: 'Read button, blink LED when pressed' },
    ],
  },

  {
    id: 'lesson_11_pwm_analog',
    title: 'Lesson 11: PWM & Analog Outputs',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['pwm', 'analog', 'duty cycle', 'frequency', 'motor control'],
    content: [
      { type: 'h1', text: 'Lesson 11: PWM' },
      { type: 'p', text: 'PWM = rapid on/off pulses. By varying duty cycle (% time ON), you control average voltage: 50% duty = half voltage. Used for motor speed, LED brightness.' },
      { type: 'example', exampleId: 'pwm_led', description: 'LED fading using PWM' },
    ],
  },

  {
    id: 'lesson_12_adc_sensors',
    title: 'Lesson 12: Reading Sensors with ADC',
    section: 'Learning Path',
    subsection: 'Zero to Embedded Systems',
    keywords: ['adc', 'analog to digital', 'sensor', 'potentiometer', 'temperature'],
    content: [
      { type: 'h1', text: 'Lesson 12: Reading Analog Sensors' },
      { type: 'p', text: 'ADC = Analog-to-Digital Converter. Reads analog voltage (0-5V) and converts to digital number (0-1023 for 10-bit). Read potentiometer, temperature sensor, light sensor.' },
      { type: 'example', exampleId: 'adc_sensor', description: 'Read potentiometer, control LED brightness' },
    ],
  },
];
