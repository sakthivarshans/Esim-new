# ⚡ Quick Start - Run VoltBench NOW

> Get VoltBench running in your browser in 5 minutes

---

## 🚀 Run It Now (5 Minutes)

### **Step 1: Open Terminal**

**On Windows:**
- Press `Win + R`
- Type `cmd` and press Enter

**Or open PowerShell:**
- Right-click desktop
- Select "Open PowerShell here"

### **Step 2: Navigate to Project**

```bash
cd d:\Temp\Esim-new
```

### **Step 3: Install Dependencies**

```bash
npm install
```

**Wait** - this downloads required libraries (1-2 minutes)

### **Step 4: Start the App**

```bash
npm run dev
```

**You should see:**
```
  VITE v8.3.0  ready in XXX ms

  ➜  Local:   http://localhost:3000/
  ➜  Press q to quit
```

### **Step 5: Open in Browser**

The app opens automatically, or manually go to:
```
http://localhost:3000
```

**🎉 You're done! VoltBench is running!**

---

## 🎮 First Things to Try

### **1. Build Your First Circuit (5 min)**

1. Click **Parts** menu (left)
2. Select **Battery** (5V) → Click on canvas
3. Click **Ground** → Click on canvas
4. Draw wire from Battery + to Ground
5. Add **Voltmeter**: Parts → Instruments → Voltmeter
6. Wire it across Battery and Ground
7. Press **F5** (Run)
8. Voltmeter shows 5.0V ✅

### **2. Try a Lesson (10 min)**

1. Click **Learn** menu
2. Select **Lesson 1: Your First Circuit**
3. Follow the step-by-step instructions
4. Build the circuit as shown
5. Press Run and watch it work

### **3. Load an Example (3 min)**

1. Click **Examples** menu
2. Select any example (e.g., "LED + Resistor")
3. Circuit loads automatically
4. Press **F5** to simulate
5. Explore the analysis panels (Scope, Dashboard, etc.)

### **4. Read Documentation (10 min)**

1. Press **?** keyboard shortcut
2. Or click **Help** → **Keyboard Shortcuts**
3. Click **Help** → **Docs** (when available)
4. Read about any component

---

## 🛠 Common Commands

### **Control Simulation**

| Key | Action |
|-----|--------|
| **F5** | Run / Pause |
| **F6** | Reset |
| **F10** | Step (1 ms) |
| **Ctrl+Z** | Undo |
| **Ctrl+S** | Save |
| **?** | Help |

### **Build Circuits**

| Action | How |
|--------|-----|
| **Place part** | Click in Parts menu, then click canvas |
| **Move part** | Click and drag |
| **Wire** | Click first pin, drag to second pin |
| **Select all** | Ctrl+A |
| **Delete** | Select and press Del |
| **Rotate** | Select and press R |

### **Manage Project**

| Action | Shortcut |
|--------|----------|
| New | Ctrl+N |
| Open | Ctrl+O |
| Save | Ctrl+S |
| Copy | Ctrl+C |
| Paste | Ctrl+V |

---

## 📊 Interface Overview

```
┌─ Top Menu Bar ────────────────────────────────────┐
│ File Edit View Simulate Parts Learn Examples Help │
├──────────────────────────────────────────────────┤
│ ┌─ Toolbar ──────────────────────────────────┐   │
│ │ ◀ ▶ ▶ ⏸ ↻ Speed ×1 Time: 0 ms             │   │
│ └────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────┤
│ ┌─────────┬─────────────────┬────────────────┐   │
│ │ Parts   │  Schematic      │  Inspector     │   │
│ │ Palette │  Canvas         │  Properties    │   │
│ │         │                 │                │   │
│ │  Battery│  ○─────○        │ Voltage: 5    │   │
│ │  Ground │  │  ◈  │        │ Max Curr: 2   │   │
│ │  LED    │  └─────┘        │  int Res: 0.1 │   │
│ │  ...    │                 │                │   │
│ └─────────┴─────────────────┴────────────────┘   │
├──────────────────────────────────────────────────┤
│ 🔭 Scope  📊 Dashboard  📟 Logic  💻 Code       │
│                                                  │
│ [Live waveforms and analysis panels below]      │
└──────────────────────────────────────────────────┘
```

---

## 🧪 Test It Works

### **Build Simple LED Circuit**

```
1. Parts → Battery (5V)
2. Parts → Resistor (1k)
3. Parts → LED (Red)
4. Parts → Ground

5. Wire: Battery+ → Resistor → LED anode → LED cathode → Ground
         Battery- → Ground

6. Press F5 (Run)
7. LED should light up! ✅
```

If this works, everything is running correctly.

---

## 🔧 If Something Doesn't Work

### **Port 3000 Already in Use**

```bash
npm run dev -- --port 3001
```

Then go to `http://localhost:3001`

### **Dependencies Not Installing**

```bash
# Delete old files
rm -rf node_modules package-lock.json

# Reinstall
npm install

# Try again
npm run dev
```

### **Can't Access http://localhost:3000**

1. Make sure terminal shows `ready in XXX ms`
2. Check that `npm run dev` is still running (don't close terminal)
3. Try refreshing browser (Ctrl+R)
4. Try different port (see above)

### **TypeScript Errors**

```bash
# Check for errors
npm run lint

# Fix issues and try again
npm run dev
```

---

## 📚 Next: Learn More

### **Read the Full README**
```bash
# See more comprehensive guide
cat README.md
```

### **Follow Lessons**
In app: Click **Learn** menu → Pick Lesson 1-12

### **Explore Documentation**
In app: Press **?** or click **Help**

### **Deploy Online**
```bash
# See deployment guide
cat VERCEL_DEPLOYMENT.md
```

---

## 🎓 Learning Path

**Hour 1:**
- Run VoltBench ✅ (you're here)
- Read UI guide (Help menu)
- Do Lesson 1

**Hour 2-3:**
- Do Lessons 2-3
- Build some circuits
- Read component documentation

**Hour 4+:**
- Do Lessons 4-12
- Program microcontrollers
- Design your own circuits

---

## 🚀 Try These First

### **Easiest (3 min)**
```
Examples → LED Circuit → Run → Done ✅
```

### **Medium (10 min)**
```
Learn → Lesson 1 → Follow steps → Done ✅
```

### **Harder (20 min)**
```
Learn → Lesson 3 → Build LED circuit from scratch → Run ✅
```

---

## 🎉 You're Ready!

Your VoltBench is now **running locally** and ready to explore!

**What to do next:**

1. ✅ Try the LED circuit above
2. ✅ Explore the Examples menu
3. ✅ Follow Lesson 1
4. ✅ Read the full documentation (Help menu)
5. ✅ Build your own circuit

---

## 💡 Pro Tips

- **Ctrl+K** - Search (when available)
- **Scroll wheel** - Zoom on canvas
- **Right-click** - Pan around
- **F** - Fit entire circuit in view
- **Ctrl+Z** - Undo (safe to experiment!)
- **F6** - Reset (if you mess up)

---

## 🆘 Get Help

- Press **?** in app for shortcuts
- Click **Help** menu → **Shortcuts & Ratings**
- Read component documentation
- Check error messages in Events panel
- Run **Self-Test** (Help menu)

---

## ✅ Verification

You know VoltBench is working if:

1. ✅ App opens at http://localhost:3000
2. ✅ You can click on Parts menu
3. ✅ You can place a component on canvas
4. ✅ You can draw wires
5. ✅ You can press F5 and simulation runs
6. ✅ Time counter advances

**All good?** Welcome to VoltBench! 🎉

---

## 🚀 Next: Deploy Online

When you're ready to share with others:

```bash
# See deployment guide
cat VERCEL_DEPLOYMENT.md
```

**Free deployment to Vercel in 10 minutes!**

---

**Happy Building! 🔌⚡**
