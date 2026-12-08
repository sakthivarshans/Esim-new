# VoltBench - Embedded Systems Circuit Simulator

> A complete, beginner-friendly circuit simulator for learning embedded systems, electronics, and microcontroller programming.

![VoltBench](https://via.placeholder.com/800x400?text=VoltBench+Circuit+Simulator)

## 🎯 What is VoltBench?

VoltBench is an interactive circuit simulator that lets you:

- 🔌 **Build circuits** with 29 real components (resistors, LEDs, transistors, microcontrollers, etc.)
- ⚡ **Simulate** DC and AC circuits in real-time
- 📊 **Measure** voltages, currents, and analyze waveforms
- 💾 **Program** microcontrollers (RV32I RISC-V and 8051 CISC) in assembly
- 📚 **Learn** with structured lessons from beginner to competent
- 📈 **Visualize** using oscilloscope, logic analyzer, and dashboards

Perfect for:
- Students learning electronics
- Beginners in embedded systems
- Engineers prototyping circuits
- Teachers creating interactive lessons

---

## 🚀 Quick Start

### Prerequisites

Make sure you have installed:
- **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
- **npm** (comes with Node.js) or **bun** (optional, faster)

Verify installation:
```bash
node --version    # Should show v18+
npm --version     # Should show 9+
```

### Installation & Running Locally

#### **Step 1: Clone or Download the Project**
```bash
cd d:\Temp\Esim-new
```

#### **Step 2: Install Dependencies**
```bash
npm install
```

**Or if using bun (faster):**
```bash
bun install
```

#### **Step 3: Start Development Server**
```bash
npm run dev
```

**Or with bun:**
```bash
bun run dev
```

#### **Step 4: Open in Browser**

The app will open automatically at:
```
http://localhost:3000
```

If it doesn't open, manually navigate to `http://localhost:3000`

---

## 📖 Usage Guide

### **First Time Using VoltBench?**

1. **Press `?`** to see keyboard shortcuts
2. **Click "Learn"** menu → Start with Lesson 1
3. **Follow the lessons** step-by-step
4. **Use "Examples"** menu for pre-built circuits
5. **Click "Docs"** (when available) for component guides

### **Basic Workflow**

1. **Build Circuit**
   - Drag components from **Parts** menu to canvas
   - Click on pins to wire them together
   - Right-click to pan, scroll to zoom

2. **Set Properties**
   - Click a component to select it
   - Edit values in **Inspector** (right panel)
   - Press Enter to apply changes

3. **Run Simulation**
   - Press **F5** (or Run button) to start
   - **F5** again to pause
   - **F10** to step 1ms forward
   - **F6** to reset to t=0

4. **Analyze Results**
   - **Scope tab** - View waveforms
   - **Dashboard tab** - See voltages/currents
   - **Logic tab** - View digital signals
   - Add **Voltmeter/Ammeter** to measure

5. **Save Your Work**
   - **File → Save Project** (Ctrl+S)
   - Downloads as `.json` file
   - **File → Open Project** (Ctrl+O) to reload

---

## 🛠 Available Commands

```bash
# Start development server (with hot reload)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Type checking
npm run lint

# Clean build artifacts
npm run clean
```

---

## 📁 Project Structure

```
Esim-new/
├── src/
│   ├── components/        # UI components (canvas, inspector, panels, etc.)
│   ├── cpu/              # Microcontroller simulators (RV32I, 8051)
│   ├── docs/             # Documentation system (guides, lessons, components)
│   ├── export/           # Export functionality (PNG, SVG, PDF, ZIP)
│   ├── lessons/          # Lesson definitions
│   ├── solver/           # Circuit solver (DC, transient, thermal)
│   ├── state/            # State management (undo/redo)
│   ├── App.tsx           # Main app component
│   └── main.tsx          # Entry point
├── public/               # Static files
├── index.html            # HTML template
├── package.json          # Dependencies & scripts
├── tsconfig.json         # TypeScript config
├── vite.config.ts        # Vite config
└── tailwind.config.js    # Tailwind CSS config
```

---

## 🎓 Learning Resources

### **Built-In Learning**
1. **Lessons** - 10 progressive lessons from beginner to advanced
2. **Examples** - Pre-built example circuits to load and study
3. **Docs** - Complete documentation for all components and UI
4. **Self-Test** - Run automated tests to check your circuits

### **Module 1: Embedded Systems Basics - 3 Beginner Experiments**

**Experiment 1: Button Controls LED (ON/OFF)** ⭐ Super Beginner
- Learn: GPIO input and output control
- Build: Button switch controlling an LED
- Measure: LED brightness and current
- Time: 5-10 minutes
- Concepts: Digital I/O, switch debouncing basics

**Experiment 2: LED Blink with Button Control** ⭐ Beginner
- Learn: Timing, loops, and controlled switching
- Build: Push button triggers automatic LED blinking pattern
- Measure: Blink frequency on oscilloscope
- Time: 10-15 minutes
- Concepts: Timing loops, power dissipation, LED brightness control

**Experiment 3: Motor Speed Control with PWM** ⭐ Beginner
- Learn: PWM (Pulse Width Modulation) for power control
- Build: Potentiometer controls motor speed via PWM signal
- Measure: Power delivery, current draw
- Time: 15-20 minutes
- Concepts: Analog input (ADC), PWM output, motor control, embedded systems architecture

### **Advanced Lessons: Architecture & Performance (Lessons 4-10)**
- Ohm's Law & Circuit Analysis
- Thermal failure & component ratings
- Transistor switching & control
- AC analysis & filtering
- Diode rectifiers & power supplies
- RV32I RISC-V microcontroller programming
- RISC vs CISC architecture comparison

### **Getting Help**
- Press `?` for keyboard shortcuts
- Click "Help" menu → "Shortcuts & Ratings"
- Read component documentation (Docs panel)
- Check error messages in Events panel

---

## 🔧 Configuration

### **Changing Simulation Parameters**

Edit properties in Inspector:
- **Battery Voltage** - Adjust power supply
- **Component Values** - Change R, C, L, etc.
- **Frequencies** - Change AC signal frequency
- **Clock Speed** - MCU processor speed (100Hz - 1MHz)

### **Failure Modes**

In **Simulate** menu:
- **Realistic** - Components fail when overloaded
- **Warn Only** - Warnings but no failures
- **Off** - No warnings or failures

### **Symbol Standards**

In **View** menu:
- **ANSI** - Traditional US symbols (zigzag resistor)
- **IEC** - International symbols (box resistor)

---

## 📊 Features

### **29 Components**
Sources, passives, switches, diodes, transistors, op-amps, logic gates, motors, relays, microcontrollers, instruments

### **Real Circuit Simulation**
- DC and transient analysis
- Thermal modeling (component heating)
- Component failure simulation
- Realistic measurements

### **Microcontroller Support**
- **RV32I** (32-bit RISC-V)
- **8051** (8-bit CISC)
- GPIO, ADC, PWM, UART, timers
- Assembly programming

### **Analysis Tools**
- Oscilloscope (4 channels)
- Logic analyzer
- Serial console (UART)
- Dashboard metrics

### **Export Options**
- PNG/SVG schematics
- PDF reports
- Assembly code
- Project files (.json)
- ZIP bundle (everything)

---

## 🐛 Troubleshooting

### **Port Already in Use**
If port 3000 is busy:
```bash
# Try a different port
npm run dev -- --port 3001
```

### **Dependencies Installation Issues**
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
```

### **Build Fails**
```bash
# Check TypeScript errors
npm run lint

# Clean and rebuild
npm run clean
npm run build
```

### **Slow Performance**
- Reduce **Sim Speed** to 1× or 0.25×
- **Reset** simulation to clear history
- Close unnecessary analysis panels

---

## 📝 Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+N` | New Circuit |
| `Ctrl+O` | Open Project |
| `Ctrl+S` | Save Project |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+A` | Select All |
| `Ctrl+C` | Copy |
| `Ctrl+V` | Paste |
| `Ctrl+X` | Cut |
| `F5` | Run/Pause |
| `F6` | Reset |
| `F10` | Step |
| `F` | Fit to Screen |
| `R` | Rotate |
| `X` | Flip Horizontal |
| `Y` | Flip Vertical |
| `Del` | Delete Selected |
| `?` | Keyboard Shortcuts |

---

## 📦 Build & Deployment

### **Build for Production**
```bash
npm run build
```

Creates optimized build in `dist/` folder.

### **Preview Production Build Locally**
```bash
npm run preview
```

---

## 📄 License

This project is provided as-is for educational purposes.

---

## 🤝 Support

If you encounter issues:

1. **Check Docs** - Most answers are in the documentation
2. **Run Self-Test** - Help → Run Self-Test
3. **Check Events** - Bottom dock shows all errors/warnings
4. **Reset Circuit** - F6 to start fresh

---

## 🚀 Next Steps

1. ✅ Install and run (`npm install && npm run dev`)
2. ✅ Explore the interface (read UI guide in Docs)
3. ✅ Follow Lesson 1 (Your First Circuit)
4. ✅ Build some circuits from Examples
5. ✅ Try programming an MCU (Lesson 9)
6. ✅ Build your own circuit!

---

**Happy Learning! 🎓**

For detailed documentation, press `?` in the app or check the **Docs** panel.
