# MODULE 1: Embedded Systems Basics - Lab Guide

**Course**: Embedded Systems & Microcontrollers  
**Module**: 1 (Fundamentals)  
**Duration**: 3 weeks (1 experiment per week)  
**Prerequisites**: None - beginner level  
**Difficulty**: ⭐ Beginner  

---

## Module Overview

Module 1 introduces students to the **basics of embedded systems** through hands-on circuit building and simple microcontroller programming. Each experiment teaches one fundamental concept and builds toward a complete understanding of how microcontrollers control real-world hardware.

### Learning Objectives

By the end of Module 1, students will understand:

✅ **Digital Input/Output (I/O)** - How MCUs read switches and control LEDs  
✅ **Timing & Control Loops** - How MCUs execute code repeatedly at precise intervals  
✅ **Power Control Techniques** - How to regulate power to motors and loads  
✅ **Real-Time Interaction** - How circuits respond to MCU commands instantly  
✅ **Hardware-Software Integration** - How code and circuits work together  

---

## 3 Experiments

### **Experiment 1: Button Controls LED (ON/OFF)** ⭐ Beginner
**Week 1 - Duration: 60-90 minutes**

Learn how MCUs control digital outputs and read digital inputs.

- 🎯 **Goal**: Press button → LED turns ON. Release → LED OFF
- 📚 **Concepts**: GPIO, digital I/O, button debouncing basics
- 🔧 **Components**: Button, LED, resistor, battery
- 📊 **Measurement**: Current, voltage, response time
- 📄 **Details**: See `EXPERIMENT_1.md`

---

### **Experiment 2: LED Blink with Button Control** ⭐ Beginner
**Week 2 - Duration: 90-120 minutes**

Learn how MCUs create timing patterns and implement control loops.

- 🎯 **Goal**: Button pressed → LED blinks automatically. Release → Blink stops
- 📚 **Concepts**: Timing loops, control flow, LED brightness
- 🔧 **Components**: Button, LED, resistor, battery
- 📊 **Measurement**: Blink frequency, power, current waveform
- 📄 **Details**: See `EXPERIMENT_2.md`

---

### **Experiment 3: Motor Speed Control with PWM** ⭐ Beginner
**Week 3 - Duration**: 90-120 minutes**

Learn how MCUs regulate power using PWM and read analog sensors.

- 🎯 **Goal**: Turn potentiometer → Motor speed changes in real-time
- 📚 **Concepts**: PWM, ADC, power control, embedded systems architecture
- 🔧 **Components**: Potentiometer, motor/relay, resistor, battery
- 📊 **Measurement**: Power, current, motor speed/torque
- 📄 **Details**: See `EXPERIMENT_3.md`

---

## Lab Schedule

### **Week 1: Experiment 1**
```
Day 1-2: Lecture on digital I/O concepts
Day 3-4: Students build circuit & test
Day 5: Lab report due, discussion of findings
```

### **Week 2: Experiment 2**
```
Day 1-2: Lecture on timing & control loops
Day 3-4: Students implement code & test
Day 5: Lab report due, compare with Exp 1
```

### **Week 3: Experiment 3**
```
Day 1-2: Lecture on PWM & analog input
Day 3-4: Students integrate potentiometer & motor
Day 5: Lab report due, review module concepts
```

---

## Student Deliverables

### For Each Experiment

**Lab Report** (40% grade):
- Purpose and objectives
- Circuit diagram (hand-drawn or screenshot)
- Measurements taken
- Analysis of results
- Answers to discussion questions
- Conclusions and observations

**Code Submission** (30% grade):
- Well-commented assembly code
- File: `experiment_X_code.asm`
- Must assemble without errors
- Must demonstrate required functionality

**Measured Data** (20% grade):
- Screenshots of oscilloscope waveforms
- Actual measurements (voltage, current, frequency)
- Comparison with expected values
- Error analysis

**Code Walkthrough** (10% grade):
- Student explains code line-by-line
- Demonstrates understanding
- Answers conceptual questions
- Shows execution trace

---

## Resources

### For Each Experiment

Each experiment includes:
- ✅ **Detailed instructions** (EXPERIMENT_X.md)
- ✅ **Sample code** (sample_code/exp_X.asm)
- ✅ **Circuit diagram** (description + screenshots)
- ✅ **Expected measurements** (voltage, current, timing)
- ✅ **Discussion questions** (critical thinking)
- ✅ **Troubleshooting guide** (common issues)

### General Resources

- **Simulator**: http://localhost:3000
- **Installation**: See `docs/INSTALLATION.md`
- **Usage Guide**: See `docs/USAGE_GUIDE.md`
- **Components Reference**: See `docs/COMPONENTS.md`
- **Troubleshooting**: See `docs/TROUBLESHOOTING.md`

---

## Lab Grading Rubric

### Overall Module Grade (100 points)

**Experiment 1** (30 points):
- Code quality: 10 pts
- Lab report: 10 pts
- Measurements: 7 pts
- Code walkthrough: 3 pts

**Experiment 2** (30 points):
- Code quality: 10 pts
- Lab report: 10 pts
- Measurements: 7 pts
- Code walkthrough: 3 pts

**Experiment 3** (30 points):
- Code quality: 10 pts
- Lab report: 10 pts
- Measurements: 7 pts
- Code walkthrough: 3 pts

**Module Exam** (10 points):
- Conceptual questions about all 3 experiments
- Identify issues in given code
- Design simple circuits

---

## Expected Learning Progression

```
Experiment 1
  ↓
  ✓ Understand GPIO basics
  ✓ Build simple circuits
  ✓ Take measurements
  ↓
Experiment 2
  ↓
  ✓ Implement timing loops
  ✓ Understand control flow
  ✓ Analyze waveforms
  ↓
Experiment 3
  ↓
  ✓ Learn power control techniques
  ✓ Understand ADC & PWM
  ✓ Integrate multiple concepts
  ↓
Ready for Module 2!
```

---

## Common Student Mistakes

### Experiment 1
❌ No resistor in series with LED (will burn out)
❌ Wrong orientation of LED (won't light)
❌ Measuring voltage wrong (across LED not across circuit)

### Experiment 2
❌ Infinite loop in code (never completes)
❌ No delay routine (code runs too fast)
❌ Timer not configured properly

### Experiment 3
❌ ADC value not converted to PWM range
❌ Potentiometer not connected to ADC
❌ Motor control not working (PWM not toggling)

**Solution**: Follow instructions carefully, verify connections, test incrementally.

---

## Support & Help

### Before Asking for Help:
1. ✅ Read the experiment documentation
2. ✅ Check troubleshooting section
3. ✅ Verify circuit connections
4. ✅ Check code syntax
5. ✅ Review the components reference

### Available Help:
- **Simulator Help**: Press `?` in simulator
- **Lessons**: Learn → Review lesson steps
- **Instructor**: Office hours
- **TA**: Lab sessions

---

## Module 1 → Module 2

After completing Module 1, students are ready for:
- **Module 2**: Interrupts & Real-Time Systems
- **Module 3**: Advanced I/O & Sensors
- **Module 4**: Communication Protocols
- **Module 5**: System Integration Project

Each module builds on previous concepts!

---

## Important Notes

📌 **Deadlines**: Lab reports due **5 days after experiment**  
📌 **Collaboration**: Code must be your own (learning, not copying)  
📌 **Late Work**: -10 pts per day late  
📌 **Safety**: Always verify circuits before testing  

---

**Ready to start? Go to `EXPERIMENT_1.md` →**
