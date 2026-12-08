# Troubleshooting Guide - VoltBench Simulator

## Installation Issues

### "npm: command not found"

**Cause**: Node.js not installed or PATH not set

**Solution**:
1. Download Node.js from https://nodejs.org/
2. Install with default settings (adds to PATH)
3. Close and reopen terminal
4. Try `npm --version` again

### "Port 3000 already in use"

**Cause**: Another application using port 3000

**Solution**:
```bash
# Option 1: Use different port
npm run dev -- --port 3001

# Option 2: Kill process using port 3000
# Windows:
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# Mac/Linux:
lsof -i :3000
kill -9 <PID>
```

### Installation very slow

**Cause**: Network connection or npm registry slow

**Solution**:
```bash
# Try bun (much faster)
bun install

# Or clear npm cache
npm cache clean --force
npm install
```

### "Cannot find module" errors

**Cause**: Dependencies not installed correctly

**Solution**:
```bash
# Remove and reinstall
rm -rf node_modules package-lock.json
npm install

# Or use npm ci (clean install)
npm ci
```

---

## Simulation Issues

### No voltage/current measured

**Problem**: Meters show 0, nothing happens when simulating

**Checklist**:
1. ✅ Is circuit complete? (All components wired)
2. ✅ Is power source connected? (Battery voltage > 0)
3. ✅ Is GND (ground) connected? (Required!)
4. ✅ Are components in correct orientation?
5. ✅ Check Inspector for component values

**Solution**:
- Add Ground (GND) to circuit - **required**
- Verify all pin connections are made
- Check Battery voltage (not 0V)
- Look for red error indicators on canvas

### LED not lighting up

**Problem**: LED placed but not glowing

**Cause**: Usually polarity or voltage issue

**Checklist**:
1. ✅ Current >= 1mA through LED
2. ✅ Voltage across LED > 1.5V (minimum)
3. ✅ LED orientation: + to anode (long leg)
4. ✅ Series resistor present (220Ω-1kΩ)
5. ✅ Brightness slider on (opacity)

**Solution**:
- Use 330Ω resistor with LED
- For 5V: use 220Ω-470Ω
- For 3.3V: use 100Ω-220Ω
- Verify LED current in Inspector

### Component burns out immediately

**Problem**: LED or resistor shows "Failed" in Events

**Cause**: Too much current or power

**Solution**:
- Add series resistor to reduce current
- Increase resistor value (Ω)
- Reduce power supply voltage
- Check Inspector ratings

### Scope shows no waveform

**Problem**: Oscilloscope tab empty or flat line

**Checklist**:
1. ✅ Probe connected to signal (not GND)
2. ✅ Simulation is running (F5)
3. ✅ Time base set appropriately
4. ✅ Voltage scale set appropriately
5. ✅ Signal actually present in circuit

**Solution**:
- Run simulation (F5)
- Check probe connections
- Adjust time base (1ms, 10ms, etc.)
- Adjust voltage scale (1V, 5V, etc.)
- Verify signal exists (use voltmeter)

### Simulation running very slowly

**Problem**: Sluggish performance, lag

**Solution**:
- Close unused panels (scope, logic, etc.)
- Reduce Scope sampling rate
- Reduce circuit complexity
- Clear Events log (too many entries)
- Reduce zoom level
- Restart simulator (F6 for reset)

---

## Microcontroller Issues

### Code won't assemble

**Problem**: Red error in Code Editor

**Common mistakes**:
- Typo in instruction name
- Wrong register name (a0 not A0)
- Missing operand
- Undefined label
- Wrong assembler syntax

**Solution**:
- Check Inspector error message carefully
- For RV32I: use lowercase (addi a0, a0, 1)
- For 8051: use uppercase (MOV A, #0x01)
- Reference correct instruction set

### GPIO not toggling

**Problem**: GPIO pin shows same voltage, doesn't change

**Checklist**:
1. ✅ Code actually writes to GPIO
2. ✅ Pin number correct (P0-P7)
3. ✅ Instructions being executed
4. ✅ Probe connected to GPIO pin

**Solution**:
- Add `sw t0, 0x40000000` (RV32I) or `setb P1_0` (8051)
- Verify GPIO address: 0x40000000
- Use Step mode (F10) to execute line by line
- Check Registers tab for PC (program counter) changing
- Verify Logic Analyzer shows signal

### Code loads but MCU doesn't run

**Problem**: Code assembled but no execution

**Checklist**:
1. ✅ Assemble button clicked (green checkmark)
2. ✅ Simulation is running (F5)
3. ✅ Infinite loop exists (code doesn't halt)
4. ✅ Clock speed set (not 0)

**Solution**:
- Click "Assemble & Load" button
- Verify green checkmark appears
- Press F5 to start simulation
- Use F10 to single-step
- Check Clock frequency in Simulate menu

### ADC always reads 0

**Problem**: Analog input not working

**Checklist**:
1. ✅ ADC connected to analog signal
2. ✅ Code reads correct ADC register
3. ✅ Signal within 0-3.3V range
4. ✅ Sampling code present

**Solution**:
- For RV32I: `lw t0, 0x40000020` (ADC_INPUT)
- Verify potentiometer connected to ADC0
- Check signal is > 0V and < 3.3V
- Add delay between reads

---

## Measurement Issues

### Incorrect voltage reading

**Problem**: Voltmeter shows wrong value

**Checklist**:
1. ✅ Probe connected correctly (across component)
2. ✅ Not measuring across power source (use battery voltage)
3. ✅ Ground reference correct

**Solution**:
- Voltmeter in parallel (across component)
- Ammeter in series (through component)
- Verify GND connections
- Check Inspector for expected values (Ohm's Law)

### Scope shows aliasing/strange waveform

**Problem**: Waveform looks distorted or sampled wrong

**Cause**: Time base or frequency mismatch

**Solution**:
- Adjust time base to show 2-3 complete cycles
- For 1kHz signal: use 1ms time base
- For 10kHz signal: use 100µs time base
- Increase sampling rate if available

### FFT shows unexpected peaks

**Problem**: Frequency analysis shows unexpected frequencies

**Cause**: Harmonics or measurement artifacts

**Solution**:
- FFT is correct (shows harmonics)
- For square wave: shows odd harmonics (1×, 3×, 5×)
- For rectified: shows DC + ripple frequency
- This is normal behavior

---

## Circuit Design Issues

### "Topology error" message

**Problem**: Circuit has an error

**Common causes**:
- Multiple voltage sources in parallel (conflict)
- Current source in series with open circuit
- Inductor in series with capacitor only
- Short circuit across voltage source

**Solution**:
- One voltage source per branch
- Add load resistor to current source
- Add series resistor to inductor/capacitor
- Remove short circuits

### Simulation won't converge

**Problem**: DC solver fails to find solution

**Causes**:
- Nonlinear circuit with no stable point
- Extreme component values
- Numerical instability

**Solution**:
- Add series resistor (~100Ω) everywhere
- Use realistic component values
- Check circuit logic (should work on paper)
- Restart simulator

### High computational load

**Problem**: CPU usage 100%, laggy

**Solution**:
- Reduce simulation timestep (Simulate menu)
- Remove unnecessary components
- Simplify circuit logic
- Use DC analysis instead of transient
- Close unused measurement panels

---

## Export Issues

### PDF export fails

**Problem**: "Export failed" error

**Solution**:
- Try PNG export first (simpler)
- Ensure circuit is valid
- Clear Events log (too much data)
- Try SVG export instead
- Check browser console (F12) for errors

### File won't save

**Problem**: "Save failed" or no download

**Solution**:
- Check browser download folder
- Allow popups for this website
- Try different browser
- Check disk space availability

### ZIP export is very large

**Problem**: Exported file is 100MB+

**Cause**: Scope history data included

**Solution**:
- Clear scope data before export (Scope tab)
- Use PNG/SVG instead of ZIP
- Reset simulation before export

---

## Performance Optimization

### For Large Classes (100+ students)

**Optimize Server**:
- Pre-build production version
- Use Vercel or similar CDN
- Cache static assets
- Implement load balancing

**Optimize Browser**:
- Clear browser cache periodically
- Close unused tabs
- Use latest browser version
- Adequate RAM (4GB minimum)

**Optimize Circuits**:
- Keep designs simple for learning
- Avoid overly complex simulations
- Use pre-made examples
- Limit scope recording time

---

## Browser Compatibility

### Chrome/Edge
✅ Fully supported, recommended

### Firefox
✅ Fully supported

### Safari
✅ Supported, may be slower

### Mobile Browsers
⚠️ Partial support, desktop recommended

---

## Getting Help

### Check These First
1. **Docs folder** - Read relevant .md files
2. **Lessons** - Follow step-by-step guides
3. **Examples** - Try pre-built circuits
4. **Keyboard Help** - Press `?`

### For Technical Issues
1. Check browser console (F12)
2. Clear browser cache
3. Try different browser
4. Restart application

### Common Resources
- `docs/INSTALLATION.md` - Setup issues
- `docs/USAGE_GUIDE.md` - Operation questions
- `labs/MODULE_1/README.md` - Experiment help
- `docs/COMPONENTS.md` - Component reference

---

**Still stuck? Check the documentation or try the Examples menu for reference circuits!**
