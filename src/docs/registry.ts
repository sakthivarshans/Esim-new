import type { CommandDoc, ErrorMessageDoc, InstructionDoc } from './types';

/** Command/Menu/Button Registry */
export const COMMAND_REGISTRY: CommandDoc[] = [
  // File Menu
  { id: 'file.new', label: 'New Circuit', shortcut: 'Ctrl+N', category: 'menu', description: 'Create a new blank circuit', whatHappens: 'Clears the workspace and starts with an empty schematic. If you have unsaved work, you will be prompted to save first.' },
  { id: 'file.open', label: 'Open Project', shortcut: 'Ctrl+O', category: 'menu', description: 'Load a saved .json project file', whatHappens: 'Opens a file browser to select a previously saved project. The circuit, code, and workspace state are restored.' },
  { id: 'file.save', label: 'Save Project', shortcut: 'Ctrl+S', category: 'menu', description: 'Download the current project as a .json file', whatHappens: 'Saves the entire circuit schematic as a JSON file that can be reopened later.' },
  { id: 'file.export_png', label: 'Export Schematic PNG', category: 'menu', description: 'Export the schematic as a 2× resolution PNG image', whatHappens: 'Downloads the current schematic as a high-resolution PNG suitable for documents and presentations.' },
  { id: 'file.export_svg', label: 'Export Schematic SVG', category: 'menu', description: 'Export the schematic as an SVG file for editing in other tools', whatHappens: 'Downloads the schematic as an SVG file that can be edited in vector graphics software.' },
  { id: 'file.export_code', label: 'Export MCU Source Code', category: 'menu', description: 'Download assembly code for the microcontrollers', whatHappens: 'Exports the assembly code from both MCUs as separate .s or .asm files.' },
  { id: 'file.export_pdf', label: 'Export PDF Report', category: 'menu', description: 'Generate a comprehensive PDF report of the circuit and simulation', whatHappens: 'Creates a multi-page PDF with schematic, component listings, code, and simulation results.' },
  { id: 'file.export_zip', label: 'Export All Bundle', category: 'menu', description: 'Download everything as a single ZIP file', whatHappens: 'Packages the project JSON, PNG, SVG, PDF report, and source code into one ZIP file.' },

  // Edit Menu
  { id: 'edit.undo', label: 'Undo', shortcut: 'Ctrl+Z', category: 'menu', description: 'Undo the last action', whatHappens: 'Reverts the workspace to the previous state. Undo history stores up to 50 states.' },
  { id: 'edit.redo', label: 'Redo', shortcut: 'Ctrl+Y', category: 'menu', description: 'Redo the last undone action', whatHappens: 'Reapplies an action that was undone.' },
  { id: 'edit.cut', label: 'Cut', shortcut: 'Ctrl+X', category: 'menu', description: 'Cut selected components and wires to clipboard', whatHappens: 'Removes the selected items and stores them for pasting elsewhere.' },
  { id: 'edit.copy', label: 'Copy', shortcut: 'Ctrl+C', category: 'menu', description: 'Copy selected components and wires to clipboard', whatHappens: 'Duplicates the selected items to the clipboard without removing them.' },
  { id: 'edit.paste', label: 'Paste', shortcut: 'Ctrl+V', category: 'menu', description: 'Paste components and wires from clipboard', whatHappens: 'Inserts a copy of the clipboard contents at a new location, with automatically updated references (R1→R2, etc.).' },
  { id: 'edit.select_all', label: 'Select All', shortcut: 'Ctrl+A', category: 'menu', description: 'Select all components and wires', whatHappens: 'Highlights all parts and connections in the circuit.' },
  { id: 'edit.delete', label: 'Delete', shortcut: 'Del', category: 'menu', description: 'Delete selected components and wires', whatHappens: 'Removes the selected items from the circuit.' },
  { id: 'edit.rotate', label: 'Rotate 90°', shortcut: 'R', category: 'menu', description: 'Rotate selected parts 90 degrees', whatHappens: 'Turns the selected components 90° clockwise, keeping wires attached.' },
  { id: 'edit.flip_x', label: 'Flip Horizontal', shortcut: 'X', category: 'menu', description: 'Mirror selected parts horizontally', whatHappens: 'Flips the selected components left-right.' },
  { id: 'edit.flip_y', label: 'Flip Vertical', shortcut: 'Y', category: 'menu', description: 'Mirror selected parts vertically', whatHappens: 'Flips the selected components top-bottom.' },

  // View Menu
  { id: 'view.overlay_voltage', label: 'Overlay: Voltage', category: 'menu', description: 'Show or hide voltage labels on the schematic', whatHappens: 'Toggles the display of computed node voltages directly on the canvas.' },
  { id: 'view.overlay_current', label: 'Overlay: Current Flow', category: 'menu', description: 'Show or hide current flow arrows', whatHappens: 'Toggles arrows showing the direction and approximate magnitude of current in wires and through components.' },
  { id: 'view.overlay_values', label: 'Overlay: Part Values', category: 'menu', description: 'Show or hide component property values', whatHappens: 'Toggles the display of resistor values, capacitances, frequencies, etc., on the schematic.' },
  { id: 'view.overlay_light', label: 'Overlay: LED Light', category: 'menu', description: 'Show or hide LED glow', whatHappens: 'Toggles the glow effect around LEDs, proportional to current.' },
  { id: 'view.overlay_health', label: 'Overlay: Health Badges', category: 'menu', description: 'Show or hide component status badges', whatHappens: 'Toggles status indicators showing which parts are overloaded, underdriven, or failed.' },
  { id: 'view.symbols_ansi', label: 'Symbols: ANSI', category: 'menu', description: 'Use ANSI (zigzag) symbols for resistors and diodes', whatHappens: 'Switches to the traditional North American symbol set.' },
  { id: 'view.symbols_iec', label: 'Symbols: IEC', category: 'menu', description: 'Use IEC (box) symbols for resistors and diodes', whatHappens: 'Switches to the International Electrotechnical Commission symbol set.' },
  { id: 'view.zoom_in', label: 'Zoom In', shortcut: '+', category: 'menu', description: 'Increase zoom level', whatHappens: 'Magnifies the schematic view.' },
  { id: 'view.zoom_out', label: 'Zoom Out', shortcut: '-', category: 'menu', description: 'Decrease zoom level', whatHappens: 'Shrinks the schematic view.' },
  { id: 'view.zoom_fit', label: 'Fit Schematic', shortcut: 'F', category: 'menu', description: 'Auto-fit schematic to window', whatHappens: 'Adjusts zoom and pan so the entire circuit is visible in the viewport.' },
  { id: 'view.dock', label: 'View Bottom Dock', category: 'menu', description: 'Show or hide the instruments and analysis panels', whatHappens: 'Toggles the bottom panel containing Scope, Logic Analyzer, UART, Dashboard, Code, and Memory tabs.' },

  // Simulate Menu
  { id: 'sim.toggle_run', label: 'Run/Pause', shortcut: 'F5', category: 'menu', description: 'Start or pause the simulation', whatHappens: 'If paused, begins advancing the simulation in real-time. If running, pauses at the current instant.' },
  { id: 'sim.step', label: 'Step Transient', shortcut: 'F10', category: 'menu', description: 'Step the simulation forward by 1 millisecond', whatHappens: 'Advances the simulation by exactly 1 ms without entering continuous running mode.' },
  { id: 'sim.reset', label: 'Reset Simulation', shortcut: 'F6', category: 'menu', description: 'Reset to t=0 and clear all failures', whatHappens: 'Clears the simulation history, resets time to zero, and unfails any failed components.' },
  { id: 'sim.replace_failed', label: 'Replace Failed Parts', category: 'menu', description: 'Unfail all failed components', whatHappens: 'Removes the failed state from all parts without resetting the simulation time.' },
  { id: 'sim.failure_realistic', label: 'Failure Mode: Realistic', category: 'menu', description: 'Components fail when ratings are exceeded', whatHappens: 'Parts will fail (burn open/short) if overstressed. Failed parts then act as open circuits or short circuits depending on failure mode.' },
  { id: 'sim.failure_warn_only', label: 'Failure Mode: Warn Only', category: 'menu', description: 'Show warnings but do not actually fail components', whatHappens: 'Parts exceed their ratings without actually failing, so the circuit continues to operate even though warnings appear.' },
  { id: 'sim.failure_off', label: 'Failure Mode: Off', category: 'menu', description: 'Disable all failure detection', whatHappens: 'Components never fail and no warnings are issued, even if ratings are vastly exceeded.' },

  // Toolbar buttons
  { id: 'toolbar.undo', label: 'Undo', category: 'toolbar', description: 'Undo', whatHappens: 'Reverts the last action.' },
  { id: 'toolbar.redo', label: 'Redo', category: 'toolbar', description: 'Redo', whatHappens: 'Reapplies an undone action.' },
  { id: 'toolbar.run', label: 'Run/Pause', category: 'run-control', description: 'Start or pause simulation', whatHappens: 'Toggles between running and paused states.' },
  { id: 'toolbar.step', label: 'Step', category: 'run-control', description: 'Step forward 1 ms', whatHappens: 'Advances the simulation by 1 millisecond.' },
  { id: 'toolbar.reset', label: 'Reset', category: 'run-control', description: 'Reset simulation', whatHappens: 'Resets time to zero and clears failures.' },

  // Canvas actions
  { id: 'canvas.place', label: 'Place Part', category: 'canvas', description: 'Add a component to the schematic', whatHappens: 'Click to add a selected part type to the canvas.' },
  { id: 'canvas.move', label: 'Move', category: 'canvas', description: 'Drag components to a new location', whatHappens: 'Click and drag to move parts; connected wires stay attached.' },
  { id: 'canvas.wire', label: 'Wire Tool', category: 'canvas', description: 'Draw a connection between pins', whatHappens: 'Click a pin, drag to another pin, and release to create a wire.' },
  { id: 'canvas.pan', label: 'Pan', category: 'canvas', description: 'Move the view without zooming', whatHappens: 'Click and drag to pan the schematic, or use middle mouse button.' },
  { id: 'canvas.zoom', label: 'Zoom', category: 'canvas', description: 'Zoom in/out using scroll wheel', whatHappens: 'Scroll wheel zooms in and out at the mouse position.' },

  // Inspector
  { id: 'inspector.info', label: 'Part Info', category: 'inspector', description: '? button shows help for selected part', whatHappens: 'Opens the documentation page for the selected component.' },
];

/** Error and Message Registry */
export const ERROR_REGISTRY: ErrorMessageDoc[] = [
  {
    id: 'err_no_ground',
    pattern: 'has no ground reference',
    severity: 'error',
    whatCausesIt: 'The circuit does not contain a Ground component, or the Ground component is not connected to the rest of the circuit.',
    howToFix: [
      { type: 'ol', items: ['Add a Ground component from the Parts > Sources & Ground menu.', 'Connect one of its pins to any node in the circuit, typically the negative rail or return path.'] },
    ],
  },
  {
    id: 'err_floating_nodes',
    pattern: 'Floating nodes detected',
    severity: 'error',
    whatCausesIt: 'One or more nodes in the circuit have no path to ground, so their voltage is undefined.',
    howToFix: [
      { type: 'ol', items: ['Identify the disconnected node visually on the schematic.', 'Connect it to ground using a wire, through a component, or via another path.'] },
    ],
  },
  {
    id: 'err_voltage_source_loop',
    pattern: 'Loop of ideal voltage sources detected',
    severity: 'error',
    whatCausesIt: 'Two or more ideal voltage sources are connected in a loop without any series resistance. This creates a mathematically unsolvable conflict.',
    howToFix: [
      { type: 'ol', items: ['Add a resistor in series with one of the voltage sources.', 'Or remove one of the conflicting voltage sources.'] },
    ],
  },
  {
    id: 'err_shorted_source',
    pattern: 'is shorted directly across itself',
    severity: 'error',
    whatCausesIt: 'A voltage source (battery or bench supply) has its positive and negative terminals connected directly together with no load, causing a short circuit.',
    howToFix: [
      { type: 'ol', items: ['Add a resistor or other load between the + and − terminals.', 'If you intended a short circuit, enable "Failure Mode: Warn Only" or "Off" to simulate it without an error.'] },
    ],
  },
  {
    id: 'err_matrix_singular',
    pattern: 'Circuit matrix is singular',
    severity: 'error',
    whatCausesIt: 'The solver could not set up the circuit equations. Usually caused by shorted ideal voltage sources or incompatible components.',
    howToFix: [
      { type: 'ol', items: ['Check for floating subcircuits isolated from ground.', 'Remove shorted voltage sources.', 'Verify all parts are properly connected.'] },
    ],
  },
  {
    id: 'warn_part_overloaded',
    pattern: 'is overloaded',
    severity: 'warning',
    whatCausesIt: 'A component is operating beyond its rated current, voltage, or power limit.',
    howToFix: [
      { type: 'ol', items: ['Reduce the applied voltage or current using a resistor or adjusting the source.', 'Use a component with higher ratings.', 'In Realistic failure mode, the part will fail (burn open/short) shortly.'] },
    ],
  },
  {
    id: 'warn_part_underdriven',
    pattern: 'is underdriven',
    severity: 'warning',
    whatCausesIt: 'A component (like an LED or transistor) is operating below the minimum current or voltage needed for proper function.',
    howToFix: [
      { type: 'ol', items: ['Increase the applied voltage or current.', 'Remove series resistance or reduce it.', 'Check that the component is properly connected to the power source.'] },
    ],
  },
  {
    id: 'info_brown_out',
    pattern: 'Brown-out',
    severity: 'info',
    whatCausesIt: 'A microcontroller\'s supply voltage has dropped below its brown-out threshold, triggering a reset.',
    howToFix: [
      { type: 'ol', items: ['Increase the supply voltage.', 'Reduce the load current draw.', 'Check for broken wires or high-resistance connections.', 'Adjust the brown-out threshold in the MCU properties if necessary.'] },
    ],
  },
];

/** Instruction Registry (skeleton - will be populated from assemblers) */
export const INSTRUCTION_REGISTRY: InstructionDoc[] = [
  // RV32I (a few examples)
  {
    mnemonic: 'ADD',
    syntax: 'add rd, rs1, rs2',
    description: 'Add two registers and store result',
    flagsAffected: [],
    cycles: 1,
    byteSize: 4,
    example: 'add x1, x2, x3  # x1 = x2 + x3',
  },
  {
    mnemonic: 'ADDI',
    syntax: 'addi rd, rs1, imm',
    description: 'Add immediate value to a register',
    flagsAffected: [],
    cycles: 1,
    byteSize: 4,
    example: 'addi x1, x1, 100  # x1 = x1 + 100',
  },
  // MCS51 (a few examples)
  {
    mnemonic: 'MOV',
    syntax: 'MOV dest, source',
    description: 'Move data between registers and memory',
    flagsAffected: [],
    cycles: 1,
    byteSize: 1,
    example: 'MOV R0, #55H  ; R0 = 0x55',
  },
];
