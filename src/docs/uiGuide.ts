import type { ContentBlock, DocsPage } from './types';

/**
 * APPLICATION UI GUIDE
 * Complete documentation for simulator controls and interface
 */

export const UI_GUIDE_PAGES: DocsPage[] = [
  {
    id: 'ui_getting_started',
    title: 'Getting Started with VoltBench',
    section: 'Application Guide',
    subsection: 'UI & Controls',
    keywords: ['getting started', 'interface', 'layout', 'canvas', 'menu'],
    content: [
      { type: 'h1', text: 'VoltBench Interface Overview' },
      { type: 'h2', text: 'Main Screen Layout' },
      {
        type: 'p',
        text: 'VoltBench organizes around a central **Schematic Canvas** (white area where you build circuits):',
      },
      {
        type: 'ul',
        items: [
          '**Top Menu Bar**: File, Edit, View, Simulate, Parts, Learn, Examples, Help.',
          '**Left Side**: Parts Palette. Drag components onto canvas.',
          '**Center**: Schematic Canvas. Where you build your circuit.',
          '**Right Side**: Inspector Panel. Edit properties of selected parts.',
          '**Bottom**: Dock Tabs. Scope, Logic Analyzer, UART, Dashboard, Code tabs. Instruments for analysis.',
          '**Toolbar**: Run/Pause, Step, Reset, Speed control, Zoom controls.',
        ],
      },
      { type: 'h2', text: 'Five Regions Explained' },
      { type: 'h3', text: '1. Canvas (Center)' },
      {
        type: 'ul',
        items: [
          'Large white area where you draw circuits.',
          'Right-click to pan.',
          'Scroll wheel to zoom.',
          'Press F to fit entire circuit in view.',
          'Click on part to select it.',
          'Ctrl+A to select all.',
        ],
      },
      { type: 'h3', text: '2. Parts Palette (Left)' },
      {
        type: 'ul',
        items: [
          'Lists all 29 available components organized by category.',
          'Categories: Sources & Ground, Passives, Switches, Semiconductors, Microcontrollers, Instruments.',
          'Click a component type to select it.',
          'Click on canvas to place selected component.',
          'Or drag directly from palette to canvas.',
        ],
      },
      { type: 'h3', text: '3. Inspector (Right)' },
      {
        type: 'ul',
        items: [
          'Shows properties of currently selected part.',
          'Edit properties (voltage, resistance, etc.) by typing values.',
          'Each property shows: Label, Current Value, Units, Suggested Range.',
          '? button (blue) shows help for selected part.',
          'Press Enter to apply change and re-solve circuit.',
        ],
      },
      { type: 'h3', text: '4. Bottom Dock Tabs' },
      {
        type: 'ul',
        items: [
          '**Scope**: Oscilloscope. Shows waveforms from scope probes.',
          '**Logic**: Logic analyzer. Shows digital signal timing.',
          '**UART**: Serial console. Shows text from microcontroller communication.',
          '**Dashboard**: Digital readouts. Shows voltages, currents, frequencies.',
          '**Code**: Assembly editor. Write MCU programs here.',
          '**Memory**: Registers and memory view for MCU debugging.',
          'Each tab has its own tools and controls.',
          'Click View menu → Bottom Dock to toggle entire dock open/closed.',
        ],
      },
      { type: 'h3', text: '5. Top Toolbar' },
      {
        type: 'ul',
        items: [
          'VoltBench logo + project name.',
          'Undo/Redo buttons.',
          'Run/Pause button (Play/Pause icon).',
          'Step button (Step Forward icon).',
          'Reset button (Rotate icon).',
          'Speed dropdown (0.25×, 1×, 4×, Max).',
          'Sim time display (how long simulation has run).',
        ],
      },
    ],
  },

  {
    id: 'ui_simulation_controls',
    title: 'Simulation Controls: Run, Pause, Step, Reset',
    section: 'Application Guide',
    subsection: 'UI & Controls',
    keywords: ['run', 'pause', 'step', 'reset', 'simulation', 'time'],
    content: [
      { type: 'h1', text: 'Simulation Controls' },
      { type: 'h2', text: 'The Four Main Controls' },
      {
        type: 'table',
        headers: ['Control', 'Button', 'Keyboard', 'What It Does'],
        rows: [
          ['Run / Pause', 'Play ▶ / Pause ⏸', 'F5', 'Start continuous simulation or pause it'],
          ['Step', '⇒ Forward', 'F10', 'Advance simulation by exactly 1 millisecond (ms)'],
          ['Reset', '↻ Circular Arrow', 'F6', 'Reset time to 0, clear all failures, restart'],
          ['Speed', 'Dropdown menu', 'N/A', 'Control simulation speed: 0.25×, 1×, 4×, or Max'],
        ],
      },
      { type: 'h2', text: 'RUN (Play ▶ Button)' },
      {
        type: 'h3',
        text: 'What It Does',
      },
      {
        type: 'p',
        text: 'Starts the simulation. Circuit evolves in real-time (or faster if speed set to 4× or Max). Time advances continuously until you press Pause.',
      },
      {
        type: 'h3',
        text: 'When to Use Run',
      },
      {
        type: 'ul',
        items: [
          'Want to watch LED blink repeatedly.',
          'Want to see circuit settle to steady state.',
          'Want to observe natural circuit behavior over time.',
          'Want to test microcontroller code running continuously.',
        ],
      },
      {
        type: 'h3',
        text: 'Example',
      },
      {
        type: 'p',
        text: 'Build LED circuit. Press Run. LED lights up. Time shows 0 ms, 1 ms, 2 ms... advancing automatically.',
      },
      { type: 'h2', text: 'PAUSE (⏸ Button)' },
      {
        type: 'h3',
        text: 'What It Does',
      },
      {
        type: 'p',
        text: 'Halts the simulation. Time freezes. Voltages, currents, and all circuit states remain at the instant you paused. Good for inspection.',
      },
      {
        type: 'h3',
        text: 'When to Use Pause',
      },
      {
        type: 'ul',
        items: [
          'Want to freeze at a specific moment to inspect voltages/currents.',
          'Want to edit component properties mid-simulation.',
          'Want to take a screenshot at a specific time.',
        ],
      },
      {
        type: 'h3',
        text: 'Example',
      },
      {
        type: 'p',
        text: 'Run simulation. At 2.5 ms, press Pause. Time freezes. Voltmeter shows exact value at that instant. Adjust resistor property. Press Run to continue from that point.',
      },
      { type: 'h2', text: 'STEP (⇒ Button, F10)' },
      {
        type: 'h3',
        text: 'What It Does',
      },
      {
        type: 'p',
        text: 'Advances simulation by exactly 1 millisecond (1 ms = 0.001 seconds). Single step. Useful for detailed inspection.',
      },
      {
        type: 'h3',
        text: 'When to Use Step',
      },
      {
        type: 'ul',
        items: [
          'Debugging microcontroller code (step through instructions).',
          'Inspecting transient response in detail.',
          'Watching capacitor charge/discharge frame-by-frame.',
          'Want precise control over time progression.',
        ],
      },
      {
        type: 'h3',
        text: 'Example',
      },
      {
        type: 'p',
        text: 'RC charging circuit. Press Step repeatedly. Watch capacitor voltage increase in 1 ms increments. Time: 0, 1, 2, 3... ms. Capacitor voltage climbs gradually.',
      },
      { type: 'h2', text: 'RESET (↻ Button, F6)' },
      {
        type: 'h3',
        text: 'What It Does',
      },
      {
        type: 'p',
        text: 'Resets simulation to time = 0. Clears all failures. Circuit returns to initial state (capacitors discharged, inductors de-energized, components healthy).',
      },
      {
        type: 'h3',
        text: 'When to Use Reset',
      },
      {
        type: 'ul',
        items: [
          'Component failed and you want to retry.',
          'Simulation ran for too long, want fresh start.',
          'Want to test same circuit again from time 0.',
          'Microcontroller has hung, want to restart code.',
        ],
      },
      {
        type: 'h3',
        text: 'Example',
      },
      {
        type: 'p',
        text: 'LED over-current and failed (burned out). Circuit stops. Press Reset. Time → 0. LED back to healthy. Run again with correct resistor value.',
      },
      { type: 'h2', text: 'Speed Control (Dropdown)' },
      {
        type: 'h3',
        text: 'Options',
      },
      {
        type: 'ul',
        items: [
          '**0.25×**: Slow motion. Useful for seeing fast transients in detail.',
          '**1×**: Real-time. 1 second of simulation = 1 second of real time.',
          '**4×**: Fast-forward. 4 seconds of simulation per 1 second real time.',
          '**Max**: Unlimited. Solver runs as fast as CPU allows. Good for reaching steady state quickly.',
        ],
      },
      {
        type: 'example',
        exampleId: 'simulation_timing',
        description: 'See: RC charging at different simulation speeds',
      },
      { type: 'h2', text: 'Time Display' },
      {
        type: 'p',
        text: 'Shows current simulation time (e.g., "2.345 s" = 2.345 seconds). Advances when Run is pressed. Resets when Reset is pressed.',
      },
    ],
  },

  {
    id: 'ui_power_supply',
    title: 'Setting Voltage: Power Supply & Battery Properties',
    section: 'Application Guide',
    subsection: 'UI & Controls',
    keywords: ['voltage', 'battery', 'bench supply', 'properties', 'adjustment'],
    content: [
      { type: 'h1', text: 'Controlling Voltage in Your Circuit' },
      { type: 'h2', text: 'Two Ways to Supply Voltage' },
      { type: 'h3', text: '1. DC Battery' },
      {
        type: 'p',
        text: 'Simple fixed voltage source. Best for basic circuits.',
      },
      {
        type: 'h3',
        text: 'How to Adjust Battery Voltage',
      },
      {
        type: 'ol',
        items: [
          'Click on Battery component in canvas (turns highlight blue when selected).',
          'Look at **Inspector panel (right side)** → shows Battery properties.',
          'Find: "Voltage" field. Shows current value (e.g., "5").',
          'Click on value. Type new voltage. Press Enter.',
          'Circuit instantly re-solves with new voltage.',
        ],
      },
      {
        type: 'h3',
        text: 'Example',
      },
      {
        type: 'ol',
        items: [
          'Build: Battery (5V) → Resistor (1k) → Ammeter → Ground.',
          'Run. Ammeter shows 5mA.',
          'Pause simulation.',
          'Select Battery. Inspector shows "Voltage: 5".',
          'Change to "10". Press Enter.',
          'Ammeter instantly jumps to 10mA (because I = 10V / 1kΩ).',
          'Change to "2". Ammeter → 2mA.',
        ],
      },
      { type: 'h3', text: '2. Bench Power Supply (Adjustable)' },
      {
        type: 'p',
        text: 'Lab-style supply with both voltage AND current limit control. Better for testing.',
      },
      {
        type: 'h3',
        text: 'How to Adjust Bench Supply',
      },
      {
        type: 'ol',
        items: [
          'Select Bench Supply component.',
          'Inspector shows three properties:',
          '• **Set Voltage**: The output voltage (0-60V). Adjust like battery.',
          '• **Current Limit**: Maximum current allowed (0.001-20A). If circuit demands more, supply limits it to this.',
          '• **Output Enabled**: true/false. Turn supply on/off.',
        ],
      },
      {
        type: 'h3',
        text: 'Example: Safe LED Power',
      },
      {
        type: 'ol',
        items: [
          'Place Bench Supply, resistor, LED, ammeter, ground.',
          'Inspector: Set Voltage = 5, Current Limit = 0.1 (100 mA), Output Enabled = true.',
          'Run. LED lights at safe brightness (actual current ~15mA).',
          'Now intentionally short the LED (remove resistor, wire + directly to −).',
          'Without bench supply: Likely would destroy circuit.',
          'With bench supply: Current Limit = 100mA. Supply limits and protects circuit!',
        ],
      },
      { type: 'h2', text: 'Function Generator (Adjustable AC/Time-Varying)' },
      {
        type: 'p',
        text: 'For AC signals, sine waves, square waves, timing tests.',
      },
      {
        type: 'h3',
        text: 'Function Generator Properties',
      },
      {
        type: 'table',
        headers: ['Property', 'Range', 'Effect'],
        rows: [
          ['Waveform', 'Sine / Square / Triangle', 'Shape of output signal'],
          ['Frequency', '0.1 Hz - 1 MHz', 'How fast the wave repeats (cycles per second)'],
          ['Amplitude', '0 - 60 V', 'Peak height of wave'],
          ['DC Offset', '−60 to +60 V', 'Shifts baseline. 0 = oscillates around 0V. 2.5V = oscillates around 2.5V'],
          ['Duty Cycle', '5 - 95 %', 'For square waves: % time the signal is HIGH'],
          ['Output Enabled', 'true / false', 'Turn output on/off'],
        ],
      },
      {
        type: 'example',
        exampleId: 'function_gen_example',
        description: 'Function Generator: 1kHz square wave test signal',
      },
    ],
  },

  {
    id: 'ui_menus_complete',
    title: 'Complete Menu Reference',
    section: 'Application Guide',
    subsection: 'UI & Controls',
    keywords: ['menu', 'file', 'edit', 'view', 'simulate', 'keyboard shortcut'],
    content: [
      { type: 'h1', text: 'Menu Reference' },
      { type: 'h2', text: 'File Menu' },
      {
        type: 'table',
        headers: ['Option', 'Keyboard', 'What It Does'],
        rows: [
          ['New Circuit', 'Ctrl+N', 'Start fresh. Clears canvas.'],
          ['Open Project', 'Ctrl+O', 'Load saved .json project file.'],
          ['Save Project', 'Ctrl+S', 'Download project as .json file.'],
          ['Export PNG', 'N/A', 'Export schematic as 2× resolution PNG image.'],
          ['Export SVG', 'N/A', 'Export schematic as vector SVG file.'],
          ['Export Code', 'N/A', 'Download MCU assembly code as .s / .asm files.'],
          ['Export PDF', 'N/A', 'Generate comprehensive PDF report (circuit + analysis).'],
          ['Export Zip', 'N/A', 'Download everything (project, PNG, SVG, PDF, code) as ZIP.'],
        ],
      },
      { type: 'h2', text: 'Edit Menu' },
      {
        type: 'table',
        headers: ['Option', 'Keyboard', 'What It Does'],
        rows: [
          ['Undo', 'Ctrl+Z', 'Undo last action.'],
          ['Redo', 'Ctrl+Y', 'Redo last undone action.'],
          ['Cut', 'Ctrl+X', 'Cut selected parts to clipboard.'],
          ['Copy', 'Ctrl+C', 'Copy selected parts to clipboard.'],
          ['Paste', 'Ctrl+V', 'Paste clipboard contents onto canvas.'],
          ['Select All', 'Ctrl+A', 'Select entire circuit.'],
          ['Delete', 'Del', 'Delete selected parts.'],
          ['Rotate 90°', 'R', 'Rotate selected parts.'],
          ['Flip Horizontal', 'X', 'Mirror horizontally.'],
          ['Flip Vertical', 'Y', 'Mirror vertically.'],
        ],
      },
      { type: 'h2', text: 'View Menu' },
      {
        type: 'table',
        headers: ['Option', 'Keyboard', 'What It Does'],
        rows: [
          ['Overlay: Voltage', 'N/A', 'Show/hide node voltage labels on canvas.'],
          ['Overlay: Current Flow', 'N/A', 'Show/hide current flow arrows.'],
          ['Overlay: Part Values', 'N/A', 'Show/hide component values (R, C, L, etc).'],
          ['Overlay: LED Light', 'N/A', 'Show/hide LED glow effect.'],
          ['Overlay: Health Badges', 'N/A', 'Show/hide component status badges (overloaded, failed).'],
          ['Symbols: ANSI', 'N/A', 'Use traditional US symbol set (zigzag resistor).'],
          ['Symbols: IEC', 'N/A', 'Use international IEC symbol set (box resistor).'],
          ['Zoom In', '+', 'Magnify view.'],
          ['Zoom Out', '−', 'Shrink view.'],
          ['Fit Schematic', 'F', 'Auto-fit entire circuit in view.'],
          ['View Bottom Dock', 'N/A', 'Toggle instruments panel (Scope, Logic, etc).'],
        ],
      },
      { type: 'h2', text: 'Simulate Menu' },
      {
        type: 'table',
        headers: ['Option', 'Keyboard', 'What It Does'],
        rows: [
          ['Run / Pause', 'F5', 'Start/pause continuous simulation.'],
          ['Step', 'F10', 'Single-step simulation 1 ms forward.'],
          ['Reset & Failures', 'F6', 'Reset time to 0, unfail components.'],
          ['Replace Failed Parts', 'N/A', 'Mark all failed components as healthy again.'],
          ['Failure Mode: Realistic', 'N/A', 'Components fail when ratings exceeded.'],
          ['Failure Mode: Warn Only', 'N/A', 'Show warnings but components don\'t fail.'],
          ['Failure Mode: Off', 'N/A', 'No failure detection, no warnings.'],
        ],
      },
      { type: 'h2', text: 'Parts Menu' },
      {
        type: 'p',
        text: 'Lists all 29 component types. Click to select, then click on canvas to place. Same as clicking in Parts Palette on left.',
      },
      { type: 'h2', text: 'Learn Menu' },
      {
        type: 'p',
        text: 'Links to lessons. 12 structured lessons from "Your First Circuit" to "ADC Sensors". Click to start lesson.',
      },
      { type: 'h2', text: 'Examples Menu' },
      {
        type: 'p',
        text: 'Pre-built example circuits (LED, resistor divider, transistor, relay, motor, etc). Click to load example onto canvas.',
      },
      { type: 'h2', text: 'Help Menu' },
      {
        type: 'table',
        headers: ['Option', 'Keyboard', 'What It Does'],
        rows: [
          ['Run Self-Test', 'N/A', 'Run automated test suite. Checks component documentation completeness.'],
          ['Shortcuts', '?', 'Show all keyboard shortcuts and component ratings.'],
        ],
      },
    ],
  },

  {
    id: 'ui_wiring_parts',
    title: 'Building Circuits: Placing & Wiring',
    section: 'Application Guide',
    subsection: 'UI & Controls',
    keywords: ['wiring', 'placing', 'connecting', 'canvas', 'wire tool', 'junction'],
    content: [
      { type: 'h1', text: 'Building Circuits Step-by-Step' },
      { type: 'h2', text: 'Step 1: Place a Component' },
      {
        type: 'ol',
        items: [
          'Open Parts Palette (left side).',
          'Click on a component (e.g., "Battery").',
          'Move mouse to canvas.',
          'Click on canvas where you want the component. Placed!',
          'Repeat for all components you need.',
        ],
      },
      { type: 'h2', text: 'Step 2: Connect Wires' },
      {
        type: 'ol',
        items: [
          'Look at component pins (circles on edges).',
          'Click on a pin (starting point). Wire tool activates.',
          'Drag to destination pin (draw line across canvas).',
          'Click on destination pin. Wire created!',
          'Repeat until circuit is complete.',
        ],
      },
      { type: 'h2', text: 'Step 3: Select & Edit Properties' },
      {
        type: 'ol',
        items: [
          'Click on a component to select it (turns blue highlight).',
          'Inspector panel (right) shows editable properties.',
          'Type new values. Press Enter to apply.',
          'Circuit re-solves with new properties.',
        ],
      },
      { type: 'h2', text: 'Tips' },
      {
        type: 'ul',
        items: [
          '**Rotate parts before wiring**: Select part, press R to rotate 90°. Easier than wiring at weird angles.',
          '**Junctions**: Where 3+ wires meet, place a junction dot (automatic). Clean layouts need fewer junction dots.',
          '**Orthogonal wires**: Wires prefer horizontal/vertical routing, not diagonal. Easier to read.',
          '**Undo**: Press Ctrl+Z if you place something wrong.',
        ],
      },
    ],
  },

  {
    id: 'ui_analyzing_results',
    title: 'Analyzing Results: Scope, Dashboard, Measurements',
    section: 'Application Guide',
    subsection: 'UI & Controls',
    keywords: ['scope', 'dashboard', 'analysis', 'measurement', 'plotting'],
    content: [
      { type: 'h1', text: 'Analyzing Circuit Behavior' },
      { type: 'h2', text: 'Bottom Dock Tabs' },
      {
        type: 'p',
        text: 'Open bottom dock (View → Bottom Dock or click tab). Five analysis tools:',
      },
      { type: 'h3', text: 'Scope (Oscilloscope)' },
      {
        type: 'ul',
        items: [
          'Displays waveforms from scope probes.',
          '4 independent channels (CH1-4), each with different color.',
          'Controls: Time/division, Volts/division, trigger, measurements.',
          'Use for: Watching signal voltages over time. Measuring frequency, peak, pulse width.',
          'Setup: Place scope probe on signal you want to monitor.',
        ],
      },
      { type: 'h3', text: 'Logic Analyzer' },
      {
        type: 'ul',
        items: [
          'Shows digital signal timing (HIGH = 5V, LOW = 0V).',
          'Each row = one signal.',
          'Useful for: Timing analysis, debugging digital circuits, verifying microcontroller outputs.',
          'Setup: Attach scope probe to digital signal (e.g., microcontroller GPIO pin).',
        ],
      },
      { type: 'h3', text: 'UART (Serial Console)' },
      {
        type: 'ul',
        items: [
          'Shows text output from microcontroller serial port.',
          'Text appears here when MCU sends UART data.',
          'Useful for: Debugging MCU code. Microcontroller prints sensor values, status messages.',
          'Setup: Wire MCU TX pin through UART component.',
        ],
      },
      { type: 'h3', text: 'Dashboard' },
      {
        type: 'ul',
        items: [
          'Digital readout panel showing circuit metrics.',
          'Displays: Node voltages, component currents, frequencies, power.',
          'Useful for: Quick sanity-check. "Is current 15mA?" Check dashboard.',
          'Updates live as simulation runs.',
        ],
      },
      { type: 'h3', text: 'Code (Assembler)' },
      {
        type: 'ul',
        items: [
          'Assembly language editor for microcontroller programs.',
          'Write code here. Assemble. Run.',
          'Two tabs: One for RV32I (RISC-V), one for MCS51 (8051).',
          'Buttons: Assemble, Load, Run, Reset.',
        ],
      },
      { type: 'h2', text: 'Meters: Voltmeter, Ammeter' },
      {
        type: 'p',
        text: 'Place directly on schematic. Values appear on canvas.',
      },
      {
        type: 'ul',
        items: [
          '**Voltmeter**: Shows voltage between its two pins. Connect in parallel.',
          '**Ammeter**: Shows current through it. Connect in series (break wire, insert ammeter).',
        ],
      },
    ],
  },

  {
    id: 'ui_troubleshooting',
    title: 'Troubleshooting: Error Messages & What To Do',
    section: 'Application Guide',
    subsection: 'UI & Controls',
    keywords: ['error', 'troubleshooting', 'circuit problem', 'solver', 'failed'],
    content: [
      { type: 'h1', text: 'Circuit Errors & How to Fix Them' },
      { type: 'h2', text: 'Common Error Messages' },
      {
        type: 'table',
        headers: ['Error Message', 'What It Means', 'How to Fix'],
        rows: [
          ['No ground reference', 'Circuit missing Ground component or not connected to it.', 'Add Ground from Sources menu. Connect its pin to your circuit.'],
          ['Floating nodes detected', 'Part of circuit not connected to ground.', 'Find the unconnected part. Wire it to ground.'],
          ['Voltage source loop', 'Two batteries fighting each other. Shorted together.', 'Add resistor in series with one battery, or remove extra battery.'],
          ['Matrix singular', 'Mathematical problem: ideal voltage sources shorted or incompatible.', 'Check for shorts. Add resistors. Verify part connections.'],
          ['Component overloaded', 'Part exceeds rating (too much current, voltage, or power).', 'Reduce circuit current (increase resistor). Check failure mode setting. Component will fail soon.'],
          ['Component underdriven', 'Too little current (e.g., LED too dim).', 'Increase current by reducing series resistor or increasing voltage.'],
          ['Brown-out', 'Microcontroller voltage dropped below threshold.', 'Increase supply voltage. Reduce load current draw.'],
        ],
      },
      { type: 'h2', text: 'Events Panel' },
      {
        type: 'p',
        text: 'Shows all warnings and errors that occur during simulation. Click error to see details.',
      },
      { type: 'h2', text: 'Failure Modes' },
      {
        type: 'ul',
        items: [
          '**Realistic**: Components fail when overloaded. Failed component becomes open circuit or short.',
          '**Warn Only**: Shows warnings but components don\'t actually fail. Good for learning.',
          '**Off**: No warnings, no failures. Good for testing extreme scenarios.',
        ],
      },
      { type: 'p', text: 'Set failure mode in Simulate menu.' },
    ],
  },
];
