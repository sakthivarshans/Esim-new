# Usage Guide - VoltBench Simulator

## Getting Started

### First Launch

1. **Open the simulator** at http://localhost:3000
2. **Press `?`** to view keyboard shortcuts
3. **Click "Learn"** menu to access lessons
4. **Start with Lesson 1** for step-by-step introduction

---

## User Interface Overview

### Top Menu Bar
- **File** - New, Open, Save projects
- **Edit** - Undo, Redo, Cut, Copy, Paste
- **View** - Change symbol standards (ANSI/IEC)
- **Simulate** - Run, Pause, Step, Reset, Failure mode settings
- **Parts** - Access component palette
- **Learn** - Access 10 guided lessons
- **Examples** - Load pre-built example circuits
- **Help** - Shortcuts and documentation

### Canvas (Center)
- Main schematic editing area
- **Left-click + drag** components to move
- **Right-click + drag** to pan
- **Scroll wheel** to zoom
- **Click on component** to select

### Left Panel - Parts Palette
- Browse all 29 available components
- **Search** (/) to find parts
- **Drag & drop** onto canvas
- **Double-click** to place at center

### Right Panel - Inspector
- View/edit selected component properties
- Change values: Voltage, Resistance, Frequency, etc.
- Real-time updates to simulation

### Bottom Panels - Measurement Tools

#### Scope (Oscilloscope)
- 4 color-coded channels (CH1-4)
- Time-domain waveform display
- FFT frequency analysis
- Automated measurements
- Trigger controls

#### Logic Analyzer
- Digital signal capture
- 4 channels with configurable thresholds
- TTL/CMOS/5V/3.3V level selection
- Timing analysis

#### Dashboard
- Real-time gauges and metrics
- Component health status
- Power consumption tracking
- Customizable widgets

#### Events Log
- Timestamped simulation events
- Errors, warnings, info messages
- Component failure notifications

#### Code Editor (for MCU)
- RV32I assembly editor
- 8051 assembly editor
- Assemble & Load button
- UART console output

#### Registers & Memory
- Live register values
- RAM/ROM inspection
- MMIO register viewing
- Breakpoint support (manual)

#### Architecture
- 5-stage pipeline visualization (RV32I)
- Instruction trace
- Performance metrics (CPI, cycles)
- RISC vs CISC comparison

---

## Basic Workflow

### 1. Build a Circuit

**Step 1: Add Components**
- Click Parts → Select category
- Drag component onto canvas
- Repeat for all components needed

**Step 2: Place Components**
- Position components for clean layout
- Use grid to align (snap-to-grid enabled)
- Right-click to rotate 90°

**Step 3: Wire Connections**
- Click on component pin
- Click on target component pin
- Wire appears on canvas
- Create all connections

**Step 4: Verify**
- Check all connections are correct
- Look for red error indicators
- Ensure Ground (GND) is connected

### 2. Configure Components

**Step 1: Select Component**
- Click on component in canvas
- Component highlights
- Inspector shows its properties

**Step 2: Edit Properties**
- Click property value in Inspector
- Type new value
- Press Enter to apply

**Step 3: Common Properties**
- **Voltage** (batteries) - 1-12V typical
- **Resistance** (resistors) - Ω, kΩ, MΩ
- **Capacitance** (capacitors) - µF, nF, pF
- **Frequency** (function gen) - Hz, kHz, MHz

### 3. Run Simulation

**Start Simulation**
```
Press F5 or click Run button
```

**Controls**
- **F5** - Play/Pause
- **F6** - Reset to t=0
- **F10** - Step 1ms forward
- **F9** - Undo last action
- **Ctrl+Z** - Undo

**Speed Control**
- Faster: `>` button in toolbar
- Slower: `<` button in toolbar
- Real-time: Clock icon button

### 4. Analyze Results

**View Measurements**
- Open **Scope** tab for waveforms
- Open **Dashboard** for gauges
- Select **Logic** tab for digital signals
- Check **Events** tab for messages

**Take Measurements**
- Use scope cursor to measure voltage
- Read RMS, peak-to-peak, frequency
- Use ammeter for current
- Use voltmeter for voltage

### 5. Save Your Work

**Save Project**
```
Ctrl+S or File → Save Project
```
Downloads as `project_name.json`

**Open Project**
```
Ctrl+O or File → Open Project
```
Select saved `.json` file

**Export Results**
- **PNG** - Schematic screenshot
- **SVG** - Vector graphic
- **PDF** - Full report with measurements
- **ZIP** - Everything (code, circuit, results)

---

## Tips & Tricks

### Keyboard Shortcuts
```
?        - Show all shortcuts
Ctrl+S   - Save project
Ctrl+O   - Open project
Ctrl+N   - New project
Ctrl+Z   - Undo
Ctrl+Y   - Redo
F5       - Play/Pause
F6       - Reset
F10      - Step 1ms
Del      - Delete selected
Ctrl+A   - Select all
```

### Canvas Tricks
- **Pan**: Right-click + drag OR middle-click drag
- **Zoom In**: Scroll wheel up OR Ctrl+ (numpad)
- **Zoom Out**: Scroll wheel down OR Ctrl- (numpad)
- **Fit View**: Ctrl+Shift+F
- **Rotate**: Right-click component → Rotate

### Component Tips
- Double-click component to edit quickly
- Drag to move, right-click to rotate
- Delete with Delete key
- Duplicate with Ctrl+C, Ctrl+V

### Measurement Tips
- Scope shows real-time data
- FFT available for frequency analysis
- Cursor tool for precise readings
- Save waveform by exporting

---

## Common Use Cases

### Measure LED Current
1. Add Ammeter in series with LED
2. Run simulation
3. Read current in Dashboard or Scope
4. Typical: 5-20mA for LED

### Test Power Supply
1. Add battery and load resistor
2. Use voltmeter on output
3. Use ammeter on output
4. Calculate power: P = V × I

### Analyze AC Signal
1. Add Function Generator
2. Connect to oscilloscope probe
3. Run simulation
4. View waveform in Scope
5. Use FFT for frequency content

### Debug MCU Circuit
1. Write assembly code
2. Load into RV32I or 8051 MCU
3. Run simulation
4. Watch GPIO pins with logic analyzer
5. View registers in real-time

---

## Troubleshooting During Use

### Simulation Runs Slowly
- Reduce zoom level
- Close unused panels
- Clear Events log (Events tab)
- Reduce Scope sampling rate

### No Voltage/Current Measured
- Check circuit is complete
- Verify power connections
- Look for red error indicators
- Check Inspector for component values

### LED Not Lighting
- Verify voltage across LED > 2V (typical)
- Check current-limiting resistor (~330Ω)
- Confirm LED polarity (+ to anode)
- Look for burn-out in Events

### Code Won't Assemble
- Check assembly syntax
- Look for undefined labels
- Verify register names (a0, a1, etc.)
- Check instruction spelling

---

**For detailed module-specific instructions, see `labs/MODULE_1/README.md`**
