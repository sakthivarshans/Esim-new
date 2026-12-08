# EXPERIMENT 3: Motor Speed Control with PWM

**Module**: 1 (Embedded Systems Basics)  
**Duration**: 90-120 minutes  
**Difficulty**: ⭐ Beginner  
**Concepts**: PWM, ADC, power control, motor control  
**Prerequisites**: Complete Experiments 1 & 2 first  

---

## Learning Objectives

After this experiment, you will understand:

✅ What PWM (Pulse Width Modulation) is  
✅ How MCUs control analog devices digitally  
✅ ADC (Analog-to-Digital Conversion) fundamentals  
✅ Motor control and power regulation  
✅ How blinking leads to analog control  

---

## Experiment Overview

### Concept

**PWM** is a technique to simulate analog control using digital on/off signals:

- Experiment 1: LED always ON (100% power)
- Experiment 2: LED blinks (50% power on average)
- Experiment 3: LED/Motor runs at any power level (0-100%)

By adjusting the **duty cycle** (ON time), you control average power delivery.

### Circuit

```
5V Battery
   ↓
[Potentiometer] → ADC input (MCU reads value)
   ↓
   
[Resistor] → Motor/Load (represents motor)
   ↓
GND
```

### How It Works

1. **User turns potentiometer** → Resistance changes
2. **MCU reads ADC** → Gets value 0-1023 (0-3.3V)
3. **MCU calculates duty cycle** → 0-100%
4. **MCU outputs PWM** → Toggle pin rapidly
5. **Motor receives average power** → Spins at proportional speed

---

## Equipment Required

| Item | Quantity | Specifications |
|------|----------|-----------------|
| Battery | 1 | 5-9V |
| Potentiometer | 1 | 1kΩ-10kΩ |
| Resistor (Load) | 1 | 100Ω-1kΩ |
| Motor/Load | 1 | DC motor or resistor as load |
| Ground | 1 | Reference node |

---

## Step-by-Step Instructions

### Part 1: Understand PWM

**PWM Principle**:
```
Motor receives: Average = Peak_Power × Duty_Cycle

Examples:
- 25% duty = 1/4 power
- 50% duty = 1/2 power (half brightness/speed)
- 75% duty = 3/4 power
- 100% duty = full power
```

### Part 2: Build the Circuit

**Components**:
1. **Battery**: 5-9V source
2. **Potentiometer**: Connected to ADC input
3. **Resistor**: Acts as load (simulates motor)
4. **Ground**: Complete the circuit

**Connections**:
```
Battery(+) → Resistor → Ground
           ↓
      Potentiometer (varies voltage)
           ↓
      ADC Input (MCU reads)
```

### Part 3: Understand ADC & Conversion

**ADC (Analog-to-Digital Converter)**:
```
Analog Input (0-3.3V) → Digital Value (0-1023)

Conversion Formula:
digital_value = (analog_voltage / 3.3V) × 1023

Examples:
- 0.0V → 0
- 0.825V → 256 (1/4 of 3.3V)
- 1.65V → 512 (1/2 of 3.3V)
- 2.475V → 768 (3/4 of 3.3V)
- 3.3V → 1023
```

### Part 4: Implement PWM Control

**Pseudo Code**:
```
loop:
  adc_value = read_ADC()           // 0-1023
  duty_cycle = adc_value / 1023    // 0.0-1.0
  frequency = 1000                 // 1kHz PWM
  on_time = duty_cycle / frequency // Calculate ON time
  
  loop forever:
    GPIO = HIGH                     // Turn motor ON
    wait(on_time)                   // For ON period
    GPIO = LOW                      // Turn motor OFF
    wait(frequency - on_time)       // For OFF period
```

### Part 5: Test and Measure

**Step 1**: Build circuit with potentiometer connected to ADC

**Step 2**: Run simulation (F5)

**Step 3**: Adjust potentiometer (0-100%)

**Expected Results**:
- Minimum pot: Motor stops (0% power)
- 25% pot: Motor slow (25% power)
- 50% pot: Motor medium speed (50% power)
- 100% pot: Motor full speed (100% power)

**Step 4**: Measure with scope
- CH1: Potentiometer voltage
- CH2: Motor control output (PWM signal)
- Observe duty cycle change as you adjust pot

### Part 6: Record Measurements

| Pot Position | ADC Read | Duty Cycle | Motor Speed | Power |
|---|---|---|---|---|
| 0% | ___ | 0% | Stopped | 0% |
| 25% | ___ | ___ | Slow | ___ |
| 50% | ___ | ___ | Medium | ___ |
| 75% | ___ | ___ | Fast | ___ |
| 100% | ___ | 100% | Full | 100% |

---

## Calculations

### ADC Value to Duty Cycle

```
duty_cycle = ADC_value / 1023

If ADC reads 512:
duty_cycle = 512 / 1023 = 0.5 = 50%
```

### Power Delivery

```
Average_Power = Peak_Power × Duty_Cycle

If motor max power is 1W at 100% duty:
At 50% duty: Power = 1W × 0.5 = 0.5W
At 25% duty: Power = 1W × 0.25 = 0.25W
```

### Relationship Between Components

```
ADC Value (0-1023)
      ↓
Duty Cycle (0-100%)
      ↓
Average Power Delivered
      ↓
Motor Speed / Brightness
```

---

## Discussion Questions

1. **Why not use analog signal directly?**
   - Why not give motor 1.65V instead of PWM?
   - What are advantages of PWM?
   - What about disadvantages?

2. **What's the relationship to Experiment 2?**
   - How is 50% duty cycle blinking = 50% duty cycle PWM?
   - What if we increase frequency to 1kHz?
   - When does human eye stop seeing flicker?

3. **What would happen with different frequencies?**
   - 100 Hz: Smooth?
   - 1 kHz: Very smooth?
   - 10 Hz: Can you see it flicker?

4. **Why is ADC needed?**
   - What does "analog" mean?
   - What does "digital" mean?
   - How does ADC convert between them?

5. **What are real-world applications?**
   - Where else is PWM used?
   - LED brightness in phones?
   - Motor speed in toys?

---

## Troubleshooting

### Motor doesn't respond to potentiometer

**Check**:
- ✓ Potentiometer connected to ADC input
- ✓ ADC code reads correct register
- ✓ Duty cycle calculated correctly
- ✓ PWM output pin toggling

**Solution**:
- Verify ADC read: `adc_val = read_ADC(0x40000020)`
- Check conversion: `duty = adc_val / 1023`
- Verify PWM toggle frequency (should be 1kHz+)

### Motor doesn't reach full speed

**Cause**: Duty cycle not reaching 100%

**Solution**:
- Adjust potentiometer to full range
- Check ADC conversion (should read 1023 at max)
- Verify PWM reaches 100% duty

### ADC always reads 0

**Cause**: Potentiometer not connected or no signal

**Solution**:
- Connect potentiometer to ADC input
- Verify voltage is between 0-3.3V
- Check ADC register address (usually 0x40000020)

---

## Extension Activities

### Challenge 1: Light a Motor with Multiple Speeds
Add brake points: 25%, 50%, 75%, 100%
Create profiles: "low speed", "cruise", "fast"

### Challenge 2: Reverse Speed Control
Map potentiometer range:
- 0-50%: Stop
- 50-75%: Forward slow
- 75-100%: Forward fast

(In later modules: add reverse speed)

### Challenge 3: Temperature-Based Control
(Future): Use temperature sensor
Higher temp → Faster fan to cool down

### Challenge 4: Speed Ramping
Instead of instant speed change:
- Gradually increase speed
- Create smooth acceleration
- Avoid sudden jerks

---

## Lab Report Requirements

### Section 1: Purpose
Explain PWM and motor speed control concept.

### Section 2: Theory
- ADC conversion formula
- Duty cycle calculation
- Relationship to Experiments 1 & 2

### Section 3: Procedure
- Circuit diagram with potentiometer
- ADC and PWM implementation
- Measurement plan

### Section 4: Results
- Measurements table (see above)
- Oscilloscope screenshots showing PWM signal
- ADC value vs duty cycle graph

### Section 5: Analysis
- Verify linear relationship (ADC → Duty)
- Verify motor speed matches power
- Explain any non-linearities

### Section 6: Conclusions
- Summary of PWM concept
- Motor control applications
- Transition to microcontroller programming

---

## Real-World Applications

**PWM is everywhere**:
- 🔌 **Power Supplies**: Switching regulators
- 💡 **LED Lighting**: Brightness control, dimmers
- ⚡ **Motors**: Speed control, fans
- 🔊 **Audio**: D-class amplifiers
- 🌡️ **Heating**: Temperature control
- 🚗 **Vehicles**: Motor control, cooling fans

**Why PWM instead of analog?**:
- More efficient (no power loss in resistors)
- Digital friendly (easy to implement)
- Precise control
- Works at any frequency

---

## Connection to Next Module

**Module 2** will introduce:
- Interrupt-driven PWM
- Precise timer control
- Multiple simultaneous PWM channels
- Sensor feedback loops

**Skills you have now**:
✅ Understanding PWM fundamentals  
✅ ADC and potentiometer reading  
✅ Motor control basics  
✅ Ready for advanced motor control!

---

## Summary

**What You Learned**:
✅ PWM (Pulse Width Modulation) principle  
✅ ADC (Analog-to-Digital Conversion)  
✅ Motor speed control  
✅ Power regulation techniques  
✅ Relationship between frequency, duty, power  

**Skills Developed**:
✅ Analog circuit understanding  
✅ Sensor integration  
✅ Power electronics basics  
✅ Real-world motor control  

---

**Congratulations on completing Module 1! You now understand GPIO, timing, and PWM—the fundamentals of embedded systems! 🎉**

**Next**: Ready for Module 2: Interrupts & Real-Time Systems
