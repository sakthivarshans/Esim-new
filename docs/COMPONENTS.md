# Components Reference - VoltBench Simulator

## Available Components (29 total)

### Power Sources

**DC Battery**
- Voltage: 1-1000V
- Internal resistance: 0.001-1MΩ
- Max current: 0.01-100A
- Realistic battery behavior with internal losses

**Bench Power Supply**
- Voltage: 0-60V
- Current limit: 0.001-20A
- CV/CC mode (Constant Voltage / Constant Current)
- Realistic lab supply

**Function Generator**
- Waveforms: Sine, Square, Triangle
- Frequency: 0.1Hz-1MHz
- Amplitude: 0-60V peak
- Output impedance: 0.01-10kΩ

**Ground**
- Reference node (0V)
- Required for all circuits

---

### Passive Components

**Resistor**
- Range: 0.01Ω-1GΩ
- Power rating: 0.01-1000W
- Thermal failure model
- Real dissipation heating

**Potentiometer**
- 3-terminal variable divider
- Range: 1Ω-100MΩ
- Wiper position: 0-100%
- Real-time adjustment

**Capacitor**
- Type: Ceramic or Electrolytic
- Range: 1pF-10F
- ESR: 0-1000Ω
- Voltage rating: 1-1000V
- Polarity checking (electrolytic)

**Inductor**
- Range: 1nH-100H
- Series DCR: 0-1000Ω
- Saturation current: 0.01-100A
- Realistic saturation behavior

**Fuse**
- Current rating: 0.01-50A
- I²t rating: 10^-4-100A²s
- Permanent open when blown
- I²t energy-based failure

---

### Switches & Controls

**SPST Switch (Single-Pole Single-Throw)**
- Contact resistance when closed: 10mΩ
- Max current: 0.1-50A
- Toggle/latching behavior
- Click to toggle on canvas

**Push Button**
- Normally open (NO)
- Max current: 0.1-50A
- Momentary contact
- Release returns to open

---

### Semiconductors

**LEDs (Red, Green, Yellow, Blue, White)**
- Forward voltage: 2.0-3.2V (color dependent)
- Max current: 30mA
- Brightness proportional to current
- Realistic color glow
- Thermal burnout model

**Signal Diode (1N4148-class)**
- Forward voltage: ~0.62V
- Saturation current: 2.5nA
- Reverse recovery: fast
- Fast switching capability

**Rectifier Diode (1N4007-class)**
- Forward voltage: ~0.66V
- Saturation current: 7nA
- Reverse recovery: moderate
- Power handling: moderate

**Zener Diode**
- Zener voltage: 1.5-100V (adjustable)
- Regulated voltage maintenance
- Reverse breakdown protection
- Reference applications

**NPN BJT (Bipolar Junction Transistor)**
- Vbe drop: ~0.7V
- Beta (hfe): ~100 typical
- Regions: Cutoff, Active, Saturation
- Ebers-Moll model

**PNP BJT**
- Vbe drop: ~0.7V (reverse polarity)
- Same characteristics as NPN
- Complementary switching

**N-channel MOSFET**
- Vth: threshold voltage
- Kp: transconductance
- Fast switching
- Minimal base current

**P-channel MOSFET**
- Complementary to N-channel
- P-type substrate
- High impedance gate

**Op-Amp (Operational Amplifier)**
- Gain: 100000+ (open-loop)
- Differential input
- Supply rail clipping
- Realistic saturation

**Logic Gates (AND, OR, NOT, NAND, NOR, XOR)**
- 5V or 3.3V logic levels
- CMOS implementation
- Realistic propagation delay
- Drive capability

---

### Electromechanical

**DC Motor**
- Armature resistance: 1-100Ω
- Inductance: 0.1-10mH
- Back-EMF constant (Ke): realistic
- Torque proportional to current
- Stall detection & protection

**Relay (SPDT)**
- Coil voltage: 5-24V typical
- Contact resistance: 10mΩ when closed
- Pull-in/drop-out hysteresis
- Flyback diode recommended
- Electromechanical delay ~10ms

**Buzzer (Passive)**
- Frequency-dependent tone
- AC activation typical
- SPL output proportional to voltage
- Simple frequency-based model

---

### Microcontrollers

**RV32I (RISC-V 32-bit)**
- Architecture: 5-stage pipeline
- Clock: 100Hz-1MHz
- Memory: 4KB ROM + 1KB RAM
- GPIO: 8 pins with 100Ω output impedance
- ADC: 2×10-bit channels
- PWM: 2 hardware channels
- Timer: Timer0 with INT0 interrupt
- UART: TX output

**8051 (Intel MCS-51 8-bit)**
- Architecture: 12-state classic
- Clock: 100Hz-1MHz
- Memory: 4KB ROM + 128B internal RAM
- GPIO: 8 pins (Port 1)
- ADC: 1×10-bit channel
- PWM: 2 hardware channels
- Timer: Timer0 with INT0 interrupt
- UART: Full-duplex SBUF

---

### Measurement Instruments

**Oscilloscope Probe**
- 4 independent channels (CH1-4)
- Color-coded: Violet, Azure, Emerald, Amber
- Impedance: 10MΩ || 10pF (typical scope)
- BNC connector
- Attenuation: 1×, 10× (simulated)

**Ammeter**
- Burden voltage: 10mΩ × I
- Measurement range: 0-100A
- Display on canvas
- Dashboard integration

**Voltmeter**
- Input impedance: 10MΩ
- Voltage range: ±1000V
- Display on canvas
- Dashboard integration

---

## Component Properties

### Common Properties

**All Components**
- Unique ID (c_r1, c_v1, etc.)
- Position (x, y) on canvas
- Rotation (0°, 90°, 180°, 270°)
- Flip (X/Y axis)
- Reference designator (R1, V1, etc.)

### Electrical Properties

**Voltage Source**
- voltage: DC voltage in volts
- internalResistance: Ω
- maxCurrent: A limit

**Resistor**
- resistance: Ω value
- powerRating: W dissipation capacity

**Capacitor**
- capacitance: F value
- esr: Equivalent Series Resistance (Ω)
- maxVoltage: breakdown voltage
- initialVoltage: starting voltage

**Inductor**
- inductance: H value
- dcr: DC resistance (Ω)
- maxCurrent: saturation current (A)
- initialCurrent: starting current

---

## Ratings & Failure Models

### Component Ratings

Each component has realistic ratings:

```
Resistor:
- Max Power: 0.25W typical
- Max Voltage: 250V
- Failure: Opens when overheated

LED:
- Max Current: 30mA
- Max Power: 100mW
- Failure: Opens when burned

Transistor:
- Max Vce: 100V typical
- Max Ic: varies by type
- Failure: Exceeding thermal limit
```

### Failure Modes

**Realistic Failure Behavior**
- Open circuit (broken connection)
- Short circuit (component failure)
- Thermal burnout (I²R heating)
- Component rated limits

**When Failure Occurs**
- Excessive current through component
- Excessive power dissipation
- Exceeding voltage rating
- Thermal overload (sustained)

---

## Component Symbols

### Symbol Standards

**ANSI (American)**
- Zigzag resistor
- Traditional symbols
- Commonly used in US

**IEC (International)**
- Box resistor
- Standard worldwide
- ISO/IEC compliant

Switch in View menu to change.

---

## Tips for Component Selection

### Practical Guidance

**For Power Supply**
- Use Battery for simple tests
- Use Bench Supply for adjustable circuits
- Use Function Generator for AC signals

**For Current Limiting**
- Always use resistor with LED (220Ω-1kΩ)
- Prevents LED burnout
- Protects circuit

**For Logic Circuits**
- Use 5V logic (standard CMOS)
- Use 3.3V logic (modern microcontrollers)
- Match impedances

**For Motor Control**
- Always use flyback diode across relay
- Prevents voltage spikes
- Protects MCU

**For Measurements**
- Use Scope for voltage/current waveforms
- Use Ammeter in series for current
- Use Voltmeter in parallel for voltage
- Use Logic Analyzer for digital signals

---

**For detailed simulator usage, see `docs/USAGE_GUIDE.md`**
