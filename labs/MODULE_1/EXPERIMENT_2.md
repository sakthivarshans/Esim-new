# EXPERIMENT 2: LED Blink with Button Control

**Module**: 1 (Embedded Systems Basics)  
**Duration**: 90-120 minutes  
**Difficulty**: ⭐ Beginner  
**Concepts**: Timing loops, control flow, blinking patterns  
**Prerequisites**: Complete Experiment 1 first  

---

## Learning Objectives

After this experiment, you will understand:

✅ How MCUs create timing patterns  
✅ Implementation of control loops  
✅ LED brightness control through toggling  
✅ How to measure frequency and period  
✅ Oscilloscope waveform analysis  

---

## Experiment Overview

### Concept

In Experiment 1, the LED was simply ON or OFF. In this experiment, the LED **blinks automatically** when the button is pressed—turning on and off at regular intervals.

**Mechanism**:
1. Button pressed → LED starts blinking
2. Code runs a loop: ON → delay → OFF → delay → repeat
3. Blinking continues until button released
4. Button released → LED stops (stays off)

### Circuit (Same as Experiment 1)

```
Battery → Switch → Resistor (330Ω) → LED → Ground
```

### Expected Behavior

| State | LED Behavior |
|-------|--------------|
| Button OPEN | LED OFF (no blink) |
| Button CLOSED | LED BLINKS (repeating on/off) |
| Toggle button | Blink starts/stops immediately |

---

## Equipment Required

Same as Experiment 1:
- 5V Battery
- SPST Switch
- 330Ω Resistor
- Red LED
- Ground
- Oscilloscope probes (2 channels for extra measurements)

---

## Step-by-Step Instructions

### Part 1: Build the Circuit

Same as Experiment 1 - reuse that circuit or rebuild it.

### Part 2: Understand the Code

The code creates a simple loop:

```
while button_is_pressed:
  LED = ON
  wait 500ms
  LED = OFF
  wait 500ms
  loop back
```

This creates a **blink frequency of 1 Hz** (1 blink per second).

### Part 3: Test the Behavior

**Step 1**: Start simulation (F5)

**Step 2**: Toggle switch between OPEN and CLOSED

**Expected Results**:
- When CLOSED: LED blinks on-off-on-off...
- When OPEN: LED stays off

**Step 3**: Measure blink frequency

Using Oscilloscope:
1. Open Scope tab
2. Add probe to LED (CH1)
3. Run simulation
4. Toggle switch CLOSED
5. Observe square wave pattern
6. Measure: 
   - Frequency = 1 Hz (1 cycle per second)
   - Period = 1 second
   - Duty cycle = 50% (on 500ms, off 500ms)

### Part 4: Adjust Blink Rate

Try different timing to understand the concept:

| Delay Time | Blink Rate | Frequency |
|-----------|-----------|-----------|
| 500ms | Very slow | 1 Hz |
| 250ms | Slow | 2 Hz |
| 100ms | Normal | 5 Hz |
| 50ms | Fast | 10 Hz |
| 10ms | Very fast | 50 Hz |

Measure different frequencies using Scope.

---

## Measurements & Analysis

### Record These Values

For blink with 500ms delay (1 Hz):

| Parameter | Measured Value | Expected |
|-----------|---|---|
| Blink frequency | ___ Hz | 1 Hz |
| Blink period | ___ sec | 1 sec |
| ON time | ___ ms | 500 ms |
| OFF time | ___ ms | 500 ms |
| Duty cycle | ___ % | 50% |
| Peak current | ___ mA | ~10 mA |
| RMS current | ___ mA | ~5 mA |

### Calculations

**Frequency vs Period**:
```
f = 1 / T
where:
  f = frequency (Hz)
  T = period (seconds)

For 500ms ON + 500ms OFF:
  T = 1 second total
  f = 1/1 = 1 Hz ✓
```

**Duty Cycle**:
```
Duty Cycle = (ON time / Total period) × 100%
           = (500ms / 1000ms) × 100%
           = 50%
```

**Average Current**:
```
I_avg = I_peak × Duty_cycle
      = 10mA × 0.5
      = 5mA
```

---

## Discussion Questions

1. **What controls the blink rate?**
   - Is it the resistor or the LED?
   - Or is it controlled by the code delay?
   - How would you make LED blink faster?

2. **What's the difference between this and Experiment 1?**
   - Experiment 1: Button directly controls LED
   - Experiment 2: Button controls the blinking pattern
   - Which is more complex? Why?

3. **What is "duty cycle"?**
   - What does 50% duty cycle mean?
   - What about 25% or 75%?
   - How would you measure it on the scope?

4. **Why does frequency matter?**
   - Can human eye see 50Hz blink?
   - What about 1Hz?
   - What frequency is "flicker"?

5. **How would you make LED fade (brightness control)?**
   - Shorter ON time = dimmer?
   - Or shorter OFF time = brighter?
   - What duty cycle would be half brightness?

---

## Troubleshooting

### LED doesn't blink (stays off)

**Checklist**:
- ✓ Switch is CLOSED
- ✓ Delay loop is running
- ✓ Measurements are showing frequency?

**Solution**:
- Try infinite loop: `while(true) { toggle_led(); }`
- Verify switch is closed: Select SW1 → Closed = TRUE
- Check simulation is running (F5)

### Blink rate is very slow/fast

**Cause**: Delay value is wrong

**Solution**:
- For ~1 blink/sec: use 500ms delay
- For 2 blinks/sec: use 250ms delay
- Try different delays and observe frequency

### Can't measure on oscilloscope

**Solution**:
- Use Scope CH1 for LED voltage
- Run simulation (F5) while observing
- Toggle button to start blinking
- May need to adjust time scale (1s, 500ms, etc.)

### Scope shows no signal

**Cause**: Probe not connected, or LED not blinking

**Solution**:
- Click LED to add probe
- Verify button is pressed (switch CLOSED)
- Check simulation is running

---

## Extension Activities

### Challenge 1: Different Blink Patterns

Create blinking patterns:
- Fast-fast-slow-slow
- Three short blinks, one long
- SOS pattern (Morse code)

### Challenge 2: Brightness Control

Adjust duty cycle to change brightness:
- 25% duty = dimmer
- 50% duty = medium
- 75% duty = brighter
- 100% duty = always on

Measure and plot brightness vs duty cycle.

### Challenge 3: Multiple LEDs

Add second LED with different blink rate:
- LED1: 1 Hz
- LED2: 2 Hz

Create interference patterns.

### Challenge 4: Frequency Sweep

Increase blink frequency gradually (100Hz to 1kHz).
When does human eye stop seeing individual blinks?

---

## Lab Report Requirements

### Section 1: Purpose
Explain blinking concept and why it's useful in embedded systems.

### Section 2: Theory
- Timing loops and delays
- Frequency, period, duty cycle
- How blinking is different from steady control

### Section 3: Procedure
- Circuit diagram (from Experiment 1)
- Describe the blinking code
- List different frequencies tested

### Section 4: Results
- Measurements table (see above)
- Oscilloscope waveform screenshots
- Frequency vs duty cycle analysis

### Section 5: Analysis
- Verify calculations match measurements
- Explain any differences
- Discuss the duty cycle effect

### Section 6: Conclusions
- Key learnings from blinking
- Real-world applications (LEDs, PWM, etc.)
- Connection to next experiment

### Section 7: Discussion Questions Answers
Answer all 5 questions thoroughly with references to measurements.

---

## Real-World Applications

**Where you see blinking LEDs**:
- Status indicators (heartbeat LED)
- Error indicators (warning lights)
- Communication signals (data transmission)
- Attention-getting (emergency lights)
- Power-save mode (pulsing to save power)

**Where you see PWM** (related to this concept):
- LED brightness control
- Motor speed control
- Audio volume
- Power supplies
- Dimmer switches

---

## Connection to Experiment 3

**Concept Bridge**:
- Experiment 1: Digital ON/OFF control
- **Experiment 2**: Timed pattern generation  ← YOU ARE HERE
- Experiment 3: Analog control using PWM

The blinking concept is a foundation for PWM, which you'll use to control motor speed in Experiment 3!

---

## Summary

**What You Learned**:
✅ Timing loops and delays  
✅ Frequency and period measurement  
✅ Duty cycle and its effects  
✅ Oscilloscope waveform analysis  
✅ Creating controlled patterns  

**Skills Developed**:
✅ Time-domain analysis  
✅ Measurement interpretation  
✅ Relationship between code and circuit behavior  
✅ Frequency concepts  

---

**Next**: Continue to `EXPERIMENT_3.md` for analog power control!
