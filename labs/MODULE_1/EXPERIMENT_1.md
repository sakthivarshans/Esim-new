# EXPERIMENT 1: Button Controls LED (ON/OFF)

**Module**: 1 (Embedded Systems Basics)  
**Duration**: 60-90 minutes  
**Difficulty**: ⭐ Beginner  
**Concepts**: Digital I/O, GPIO, button debouncing  

---

## Learning Objectives

After completing this experiment, you will:

✅ Understand how MCUs control digital outputs (GPIO)  
✅ Understand how MCUs read digital inputs  
✅ Build a real circuit in the simulator  
✅ Take electrical measurements  
✅ Debug simple embedded systems  

---

## Experiment Overview

### What You'll Build

```
5V Battery
   ↓
  [Switch SW1]
   ↓
  [Resistor R1 = 330Ω]
   ↓
  [LED D1 (Red)]
   ↓
  GND (Ground)
```

### What You'll Learn

**Problem**: How can a microcontroller (MCU) control an LED?

**Answer**: 
- GPIO pin is set to OUTPUT mode
- Write HIGH (5V) to turn LED ON
- Write LOW (0V) to turn LED OFF
- Button press → LED ON instantly
- Button release → LED OFF instantly

---

## Equipment Required

| Item | Quantity | Specifications |
|------|----------|-----------------|
| Battery (V1) | 1 | 5V |
| LED (D1) | 1 | Red, any size |
| Resistor (R1) | 1 | 330Ω (or 220Ω-470Ω) |
| Switch (SW1) | 1 | SPST, latching |
| Ground (GND) | 1 | Reference node |
| Probe (scope) | 1 | Channel 1 (voltage) |

---

## Step-by-Step Instructions

### Part 1: Build the Circuit

**Step 1: Open Simulator**
- Navigate to http://localhost:3000
- You should see the VoltBench interface

**Step 2: Create New Project**
- File → New Project
- Or use pre-made "Starter Circuit"

**Step 3: Add Components**
Using the Parts Palette on the left:

1. **Battery (V1)**
   - Drag "DC Battery" from Parts → Sources & Ground
   - Place on canvas (left side)
   - Set Voltage: 5V (default is fine)

2. **Switch (SW1)**
   - Drag "SPST Switch" from Parts → Switches
   - Place below/near battery
   - Property: Closed = FALSE (initially open)

3. **Resistor (R1)**
   - Drag "Resistor" from Parts → Passives
   - Place to the right of switch
   - Property: Resistance = 330Ω

4. **LED (D1)**
   - Drag "LED" (Red) from Parts → Semiconductors
   - Place to the right of resistor
   - Property: (default is fine)

5. **Ground (GND)**
   - Drag "Ground" from Parts → Sources & Ground
   - Place below LED (bottom of circuit)

**Step 4: Connect Components**
Wire the circuit together. Click on pins to connect:

```
Battery(+)  → Switch(1) → Resistor(A) → LED(+) → LED(-) → Ground
Battery(-)  ────────────────────────────────────────────────► Ground
```

Connections needed:
1. Battery positive pin → Switch pin 1
2. Switch pin 2 → Resistor pin A
3. Resistor pin B → LED anode (long leg)
4. LED cathode (short leg) → Ground
5. Battery negative → Ground

**Step 5: Verify Circuit**
- Look for red error indicators (none = good)
- All pins should show connections
- Circuit forms a complete loop

---

### Part 2: Run Simulation

**Step 1: Start Simulation**
```
Press F5  or  Click Play button
```

You should see:
- Simulation timer running (top left)
- Real-time measurements updating

**Step 2: Toggle the Switch**
- Click on SW1 (switch) in the circuit
- Or select SW1 → Inspector → Toggle "Closed"

**Expected Behavior**:
- Switch OPEN (closed=FALSE): LED OFF (no glow)
- Switch CLOSED (closed=TRUE): LED ON (red glow)

**Step 3: Take Measurements**
Watch the Inspector and Dashboard as you toggle:
- Voltage across LED: ~2V (when ON)
- Current through circuit: ~10mA (when ON)
- LED brightness: Visible (when ON)

---

### Part 3: Analyze Results

**Step 1: Open Oscilloscope**
- Click "Scope" tab at bottom

**Step 2: Add Probe to LED**
- Select Scope CH1
- Click LED in circuit to probe voltage
- Or select Ammeter to measure current

**Step 3: Toggle Switch and Observe**
- Press F5 to run simulation
- Toggle SW1 repeatedly
- Watch voltage step between 0V and 2V
- Current jumps between 0mA and ~10mA

**Step 4: Record Measurements**

| Parameter | Value | Expected |
|-----------|-------|----------|
| Voltage when ON | ___ V | 1.5-2.5V |
| Voltage when OFF | ___ V | 0V |
| Current when ON | ___ mA | 8-15mA |
| Current when OFF | ___ mA | 0mA |
| Response time | < 1 ___ | < 1ms |

**Step 5: Verify with Ohm's Law**
```
V = I × R

For LED when ON:
- Battery voltage: 5V
- LED forward voltage: ~2V
- Remaining voltage: 5V - 2V = 3V (across R1)

Current through R1:
I = V / R = 3V / 330Ω = 9.1 mA ✓

This matches your measurement!
```

---

## Discussion Questions

Answer these questions to demonstrate understanding:

1. **Why is the resistor necessary?**
   - What would happen without it?
   - What if you used 10Ω instead of 330Ω?
   - What if you used 10kΩ instead?

2. **What is LED forward voltage?**
   - Why does it only drop ~2V?
   - Would it work with 3V battery?
   - What about 1V battery?

3. **What controls whether LED is ON or OFF?**
   - Is it the button directly?
   - Or is it a signal from the MCU?
   - In a real system, how would an MCU connect?

4. **What is "GPIO"?**
   - What does it stand for?
   - How many GPIO pins does RV32I have?
   - What does "OUTPUT" mode mean?

5. **What happens if you short-circuit the LED?**
   - Try using a 10Ω resistor
   - What happens in the Events log?
   - What does "OVERLOADED" mean?

---

## Troubleshooting

### LED doesn't light up

**Checklist**:
- ✓ Switch is CLOSED (Closed = TRUE)
- ✓ Resistor < 1kΩ (try 330Ω)
- ✓ LED polarity correct (+ to anode/long leg)
- ✓ Voltage > 2V across LED
- ✓ All connections made (no gaps)

**Solution**: 
- Verify switch is closed: Select SW1 → Inspector → Check "Closed"
- Verify resistor value: Select R1 → Change to 330Ω
- Verify LED orientation: Select D1 → Check symbol (long leg up)

### LED only partially bright

**Cause**: Resistance too high, current too low

**Solution**:
- Reduce resistor: Try 220Ω instead of 470Ω
- Verify battery voltage: Should be 5V
- Check Inspector for actual current (~9mA target)

### LED burns out ("Failed" in Events)

**Cause**: Current too high (no resistor or low resistor)

**Solution**:
- Add resistor if missing
- Increase resistor value (330Ω → 470Ω)
- Or reduce battery voltage
- Use File → Undo to revert and restart

### No current measured

**Cause**: Circuit not complete or switch open

**Solution**:
- Close the switch (SW1 Closed = TRUE)
- Verify all connections made
- Check for red error indicators
- Use Ammeter to measure current in circuit

---

## Extension Activities

### Challenge 1: Different LED Colors
Repeat with different LED colors:
- **Red**: ~2.0V forward voltage
- **Green**: ~2.1V forward voltage
- **Blue**: ~3.1V forward voltage

Compare current for each color. Why different?

### Challenge 2: Different Resistor Values
Try resistors: 100Ω, 220Ω, 330Ω, 470Ω, 1kΩ

Measure current for each. Plot I vs R.

### Challenge 3: Faster Response
Toggle switch rapidly. How fast can the system respond?
(Should be < 1ms)

### Challenge 4: Multiple LEDs
Add 2-3 LEDs in series. What happens to voltage?
What about current?

---

## Lab Report Requirements

### Section 1: Purpose
Explain what this experiment teaches and why it matters.

### Section 2: Theory
- What is GPIO?
- How does Ohm's Law apply?
- Why do we need a resistor?

### Section 3: Procedure
- Describe circuit you built
- Include diagram (draw or screenshot)
- List all component values used

### Section 4: Results
- Include measurements table
- Screenshots of oscilloscope waveforms
- Actual values vs expected values

### Section 5: Analysis
- Did measurements match theory?
- Explain any discrepancies
- What did you learn?

### Section 6: Conclusions
- Summary of findings
- Practical applications
- What comes next?

### Section 7: Answers to Discussion Questions
Answer all 5 questions thoroughly.

---

## Code Walkthrough (If Using MCU)

For **future modules**, this circuit would use code like:

```assembly
; RV32I: Button Controls LED
; P0 = LED (output)
; P1 = Button (input)

setup:
  li t0, 0x40000000  ; P0 = output mode
  
loop:
  lw t1, 0x40000010  ; Read P1 (button)
  beq t1, zero, led_off
  
  ; Button pressed
  li t0, 1
  sw t0, 0x40000000  ; P0 = HIGH (LED ON)
  j loop
  
led_off:
  li t0, 0
  sw t0, 0x40000000  ; P0 = LOW (LED OFF)
  j loop
```

This shows how GPIO makes the same behavior automatic!

---

## Summary

**What You Learned**:
✅ GPIO basics (input/output control)  
✅ Ohm's Law applied to circuits  
✅ LED characteristics & forward voltage  
✅ How to take electrical measurements  
✅ Debugging simple circuits  

**Skills Developed**:
✅ Circuit design & building  
✅ Using oscilloscope  
✅ Analyzing waveforms  
✅ Critical thinking  
✅ Technical documentation  

---

**Next**: Continue to `EXPERIMENT_2.md` for timing and control loops!
