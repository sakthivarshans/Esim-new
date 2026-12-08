# Architecture - VoltBench Simulator

## System Overview

```
┌─────────────────────────────────────────────────────────┐
│                   VoltBench Simulator                   │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌──────────────────────────────────────────────────┐  │
│  │          User Interface (React + TypeScript)     │  │
│  │  - Canvas, Inspector, Panels, Menus              │  │
│  └──────────────┬───────────────────────────────────┘  │
│                 │                                        │
│  ┌──────────────▼───────────────────────────────────┐  │
│  │       Circuit & Project Management               │  │
│  │  - Component placement                           │  │
│  │  - Wire connections                              │  │
│  │  - Property editing                              │  │
│  │  - Undo/Redo system                              │  │
│  └──────────────┬───────────────────────────────────┘  │
│                 │                                        │
│  ┌──────────────▼───────────────────────────────────┐  │
│  │       Simulation Engine (Worker Thread)          │  │
│  │  ├─ DC Solver (steady-state analysis)            │  │
│  │  ├─ Transient Solver (time-domain)               │  │
│  │  ├─ Device Models (R,L,C,diode,transistor)      │  │
│  │  ├─ Thermal Model (failure detection)            │  │
│  │  └─ MCU Simulation (RV32I, 8051)                 │  │
│  └──────────────┬───────────────────────────────────┘  │
│                 │                                        │
│  ┌──────────────▼───────────────────────────────────┐  │
│  │         Analysis & Measurement Tools             │  │
│  │  - Oscilloscope (scope, FFT)                     │  │
│  │  - Logic Analyzer                                │  │
│  │  - Dashboard metrics                             │  │
│  │  - Register/Memory viewer                        │  │
│  └──────────────┬───────────────────────────────────┘  │
│                 │                                        │
│  ┌──────────────▼───────────────────────────────────┐  │
│  │           Export & Reporting                     │  │
│  │  - PNG/SVG export                                │  │
│  │  - PDF report generation                         │  │
│  │  - Project JSON save/load                        │  │
│  │  - ZIP bundle creation                           │  │
│  └──────────────────────────────────────────────────┘  │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## Directory Structure

```
Esim-new/
│
├── src/
│   ├── components/              # React UI components
│   │   ├── ArchitecturePanel.tsx
│   │   ├── BottomDock.tsx
│   │   ├── CodeEditorPanel.tsx
│   │   ├── DashboardPanel.tsx
│   │   ├── InspectorPanel.tsx
│   │   ├── LogicAnalyzerPanel.tsx
│   │   ├── ScopePanel.tsx
│   │   ├── SchematicCanvas.tsx
│   │   ├── TopMenuBar.tsx
│   │   └── [other panels]
│   │
│   ├── cpu/                     # Microcontroller simulators
│   │   ├── architectureModel.ts # Pipeline & performance
│   │   ├── mcs51Assembler.ts    # 8051 assembly
│   │   ├── mcs51Core.ts         # 8051 simulator
│   │   ├── rv32iAssembler.ts    # RV32I assembly
│   │   ├── rv32iCore.ts         # RV32I simulator
│   │   └── types.ts             # MCU type definitions
│   │
│   ├── solver/                  # Circuit simulation
│   │   ├── dcSolver.ts          # DC analysis
│   │   ├── transientSolver.ts   # Time-domain solver
│   │   ├── deviceModels.ts      # Component models
│   │   ├── partsCatalog.ts      # Component definitions
│   │   ├── thermalModel.ts      # Temperature/failure
│   │   ├── scopeMath.ts         # Waveform analysis
│   │   └── types.ts             # Solver type definitions
│   │
│   ├── lessons/                 # Educational content
│   │   └── lessonsCatalog.ts   # All lesson definitions
│   │
│   ├── export/                  # Export functionality
│   │   ├── exportImage.ts       # PNG/SVG export
│   │   ├── exportPdfReport.ts   # PDF generation
│   │   ├── exportProject.ts     # JSON save/load
│   │   └── exportZip.ts         # ZIP bundle
│   │
│   ├── state/                   # State management
│   │   ├── projectModel.ts      # Circuit state
│   │   └── useUndoRedo.ts       # Undo/Redo system
│   │
│   └── App.tsx                  # Main application
│
├── docs/                        # Documentation
│   ├── INSTALLATION.md
│   ├── USAGE_GUIDE.md
│   ├── ARCHITECTURE.md (this file)
│   ├── COMPONENTS.md
│   └── TROUBLESHOOTING.md
│
├── labs/                        # Lab modules & experiments
│   ├── MODULE_1/
│   │   ├── README.md
│   │   ├── EXPERIMENT_1.md
│   │   ├── EXPERIMENT_2.md
│   │   ├── EXPERIMENT_3.md
│   │   └── sample_code/
│   ├── MODULE_2/
│   ├── MODULE_3/
│   ├── MODULE_4/
│   └── MODULE_5/
│
├── README.md                    # Main documentation
├── package.json                 # Dependencies
├── tsconfig.json               # TypeScript config
├── vite.config.ts              # Build config
└── tailwind.config.js          # Styling config
```

---

## Component Architecture

### UI Layer (React Components)

**Main Container: App.tsx**
- Manages overall application state
- Handles user interactions
- Coordinates between panels
- Manages undo/redo

**Schematic Canvas**
- SVG-based circuit editor
- Component placement & wiring
- Real-time visualization
- Overlay system (voltage, current, etc.)

**Panels (Bottom Dock)**
- Scope (oscilloscope)
- Logic Analyzer
- Dashboard
- Code Editor
- Registers/Memory
- Architecture
- Events Log

**Side Panels**
- Parts Palette (left)
- Inspector (right)
- Lesson Panel (floating)

### Simulation Layer

**DC Solver**
- Modified nodal analysis (MNA)
- Newton-Raphson iteration
- Steady-state calculations
- GPIO/component coupling

**Transient Solver**
- Time-stepping integration
- Capacitor/Inductor charging
- Event-driven updates
- Scope data collection

**Device Models**
- Resistor: Ohm's Law (V=IR)
- Capacitor: I=C·dV/dt
- Inductor: V=L·dI/dt
- Diode: Exponential model (I=Is(e^(V/nVt)-1))
- BJT: Ebers-Moll model
- MOSFET: Level-1 model
- LED: Diode + brightness model
- Motor: Torque + back-EMF

**Thermal Model**
- Component temperature tracking
- Power dissipation calculation (P=I²R)
- Failure detection
- Component burnout simulation

### MCU Simulation Layer

**RV32I (RISC-V)**
- 32-bit processor model
- 5-stage pipeline
- 32 general-purpose registers
- 4KB ROM + 1KB RAM
- GPIO (8 pins), ADC, PWM, UART, Timer

**8051 (Intel MCS-51)**
- 8-bit processor model
- Classic 12-state pipeline
- 128 bytes internal RAM
- 4KB ROM
- GPIO (8 pins), ADC, PWM, UART, Timer

**Features**
- Real-time co-simulation with circuits
- GPIO pin coupling (read/write)
- ADC sampling
- PWM output generation
- Interrupt handling
- UART console output

### Worker Thread

**solverWorker.ts**
- Runs simulation in background
- Non-blocking UI updates
- Efficient computation
- Event-based communication

---

## Data Flow

### User Creates Circuit
```
User clicks canvas
  ↓
App.tsx receives event
  ↓
Update projectModel state
  ↓
Trigger solver worker
  ↓
Display results on canvas
```

### User Runs Simulation
```
User presses F5
  ↓
Solver worker starts iteration loop
  ↓
DC or Transient analysis
  ↓
Update component telemetry
  ↓
Collect scope data
  ↓
Send results back to UI
  ↓
Render waveforms & gauges
```

### MCU Code Execution
```
User writes assembly code
  ↓
Assemble to machine code
  ↓
Load into MCU memory
  ↓
Solver couples MCU + circuit
  ↓
Each time step:
  - Solver reads ADC
  - Solver updates GPIO
  - MCU executes instruction
  - Circuit responds to GPIO change
  ↓
Visible in Scope, Registers, etc.
```

---

## Key Technologies

### Frontend
- **React 18** - UI framework
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **SVG** - Schematic rendering
- **Vite** - Build tool

### Simulation
- **Web Workers** - Background processing
- **Numerical methods** - MNA, Newton-Raphson
- **Differential equations** - Transient analysis
- **Physics models** - Component behavior

### Export
- **html2canvas** - Screenshot capture
- **PDFKit** - PDF generation
- **JSZip** - ZIP compression

---

## Performance Considerations

### Optimization Strategies
1. **Worker Thread** - Solver doesn't block UI
2. **Lazy Rendering** - Only update changed elements
3. **Efficient Data Structures** - Sparse matrices for MNA
4. **Scope Buffering** - Limited history (120K samples max)

### Solver Efficiency
- Adaptive time-stepping for transient
- Convergence detection for DC
- Early failure detection
- Caching of repeated calculations

---

## Extension Points

### Adding New Components
1. Add definition to `partsCatalog.ts`
2. Add device model to `deviceModels.ts`
3. Add SVG symbol to `PartSymbol.tsx`
4. Add solver coupling (MNA stamps)

### Adding New Lessons
1. Create circuit function in `sampleCircuits.ts`
2. Add lesson definition to `lessonsCatalog.ts`
3. Define lesson steps with check functions
4. Test in Lessons panel

### Adding New Analysis Tools
1. Create new panel component
2. Connect to scope data or MCU state
3. Register in `BottomDock.tsx`
4. Export results capability

---

## Testing

### Unit Tests
- Component models
- Solver algorithms
- Assembler correctness

### Integration Tests
- Full simulation cycle
- Circuit + MCU coupling
- Export functionality

### Manual Testing
- Use example circuits
- Run lesson steps
- Verify measurements
- Test edge cases

---

**For specific component documentation, see `docs/COMPONENTS.md`**
