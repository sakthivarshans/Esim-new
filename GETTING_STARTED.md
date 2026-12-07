# 📖 Getting Started with VoltBench

> Choose your path: Run locally, deploy online, or learn more

---

## 🚀 Quick Links

| Goal | Time | Link |
|------|------|------|
| **Run it NOW** | 5 min | [QUICK_START.md](QUICK_START.md) |
| **Full README** | 10 min | [README.md](README.md) |
| **Deploy to Vercel** | 10 min | [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) |
| **Complete Docs** | -- | Press `?` in app or read Docs panel |

---

## 🎯 Choose Your Path

### **Path A: I Want to Run It Now** ⚡

1. Open terminal
2. Run these 3 commands:
```bash
cd d:\Temp\Esim-new
npm install
npm run dev
```
3. Opens in browser at `http://localhost:3000`
4. **Done!** Start learning 🎓

→ See: [QUICK_START.md](QUICK_START.md) for more details

---

### **Path B: I Want to Deploy Online** 🌐

1. Create GitHub account
2. Push code to GitHub
3. Deploy to Vercel (1 click)
4. App is live and shareable

→ See: [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) for step-by-step

**Result:** Live URL like `https://voltbench-abc123.vercel.app`

---

### **Path C: I Want to Learn More** 📚

1. Read [README.md](README.md) for overview
2. Run app locally
3. Press `?` in app for help
4. Click **Help** menu for shortcuts
5. Follow **Lessons** 1-12
6. Explore **Docs** panel

---

## 📋 System Requirements

Before you start, make sure you have:

- **Node.js v18+** - [Download](https://nodejs.org/)
- **npm** (comes with Node.js)
- **A code editor** (optional) - [VS Code](https://code.visualstudio.com/)
- **5 minutes** ⏱️

---

## 🏃 Fastest Path (5 Minutes)

```bash
# 1. Navigate to project
cd d:\Temp\Esim-new

# 2. Install dependencies (1-2 min)
npm install

# 3. Start dev server (20 sec)
npm run dev

# 4. Browser opens automatically!
# If not: go to http://localhost:3000
```

**That's it!** VoltBench is running. 🚀

---

## 🎓 First Steps

### **Step 1: Explore the Interface (2 min)**
- Look at top menu (File, Edit, View, Simulate, etc.)
- Check left panel (Parts Palette)
- See right panel (Inspector)
- Note bottom dock (Analysis tabs)

### **Step 2: Try Your First Circuit (5 min)**
- Parts → Battery
- Parts → Ground
- Draw wire from Battery to Ground
- Add Voltmeter
- Press F5
- See 5.0V reading ✅

### **Step 3: Try a Lesson (10 min)**
- Click **Learn** menu
- Select **Lesson 1: Your First Circuit**
- Follow the steps
- Build the circuit
- Verify it works

### **Step 4: Check the Documentation**
- Press `?` for shortcuts
- Click **Docs** panel (when available)
- Read about components
- Learn how to use the app

---

## 🔧 Useful Commands

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Check for TypeScript errors
npm run lint

# Preview production build
npm run preview

# Clean build files
npm run clean
```

---

## 📂 What's Included

```
VoltBench/
├── 29 Components     - Resistors, LEDs, transistors, MCUs, etc.
├── 12 Lessons        - Progressive learning path
├── Complete Docs     - 3,022 lines of documentation
├── Examples          - 20+ pre-built circuits
├── Analysis Tools    - Scope, Logic Analyzer, Dashboard
├── MCU Simulators    - RV32I (RISC-V) and 8051
└── Export Options    - PNG, SVG, PDF, ZIP
```

---

## 🚀 Deployment Options

### **Option 1: Vercel (Recommended)**
- ✅ Free
- ✅ Automatic deployments from GitHub
- ✅ HTTPS included
- ✅ Fast worldwide CDN
- ⏱️ 10 minutes to deploy

[See VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md)

### **Option 2: GitHub Pages**
- ✅ Free
- ✅ Uses GitHub
- ⚠️ Manual deployment needed
- ⏱️ 15 minutes to deploy

### **Option 3: Traditional Hosting**
- Build with `npm run build`
- Upload `dist/` folder to any web host
- Requires some technical knowledge

---

## ❓ Common Questions

### **Q: Do I need to know coding?**
**A:** No! VoltBench is a visual tool. You click to place components and draw wires. No coding required (unless you want to program MCUs, which we teach).

### **Q: Can I save my circuits?**
**A:** Yes! **File → Save Project** (Ctrl+S) downloads as `.json`. Load with **File → Open**.

### **Q: Does it work offline?**
**A:** Yes! Once you run it, everything is local. Internet not required.

### **Q: Can I use it on mobile?**
**A:** Yes, the interface is responsive. Works on iPad, tablets, phones (though desktop is easier).

### **Q: What if I make a mistake?**
**A:** Press **F6** to reset, or **Ctrl+Z** to undo. Everything is safe to experiment with!

### **Q: How do I learn?**
**A:** 
1. Follow the **Lessons** (12 progressive lessons)
2. Read the **Documentation** (complete guides)
3. Try the **Examples** (pre-built circuits)
4. Experiment! (Undo is your friend)

### **Q: Can I program microcontrollers?**
**A:** Yes! Lessons 9-12 teach MCU programming. Write assembly code and see it run in real-time.

### **Q: Is it free?**
**A:** Yes! 100% free, forever.

---

## 🎓 Learning Path

```
Day 1 (1 hour):
  → Run app
  → Understand interface
  → Do Lesson 1-2
  → Build first circuits

Day 2 (1-2 hours):
  → Do Lesson 3-4
  → Understand Ohm's Law
  → Build more circuits
  → Measure results

Day 3-4 (2-4 hours):
  → Do Lesson 5-7
  → Learn capacitors, transistors, motors
  → Build real circuits

Day 5+ (ongoing):
  → Do Lesson 8-12
  → Learn microcontroller programming
  → Write assembly code
  → Design your own projects

Result: Competent embedded systems engineer! 🚀
```

---

## 📞 Support & Help

### **In-App Help**
- Press `?` for keyboard shortcuts
- Click **Help** menu
- Read **Docs** panel
- Check error messages in Events panel

### **Learning Resources**
- **Lessons** - 12 progressive lessons
- **Examples** - Pre-built circuits to study
- **Documentation** - Complete guides for all 29 components
- **UI Guide** - How to use every control

### **If You Get Stuck**
1. Read the error message carefully
2. Check the Docs panel
3. Try pressing F6 (Reset)
4. Try again with correct values

---

## ✅ Installation Checklist

- ✅ Node.js installed (`node --version` shows v18+)
- ✅ Project folder accessible (`cd d:\Temp\Esim-new` works)
- ✅ Terminal open and ready
- ✅ 5 minutes free
- ✅ Browser ready

**Ready?** Run these commands:
```bash
cd d:\Temp\Esim-new
npm install
npm run dev
```

---

## 🎉 You're Ready!

Pick a path above and get started:

| Goal | Time | Action |
|------|------|--------|
| **Run now** | 5 min | [QUICK_START.md](QUICK_START.md) |
| **Learn more** | 10 min | [README.md](README.md) |
| **Deploy online** | 10 min | [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) |

---

## 🚀 Next Step

**Choose one:**

1. 👉 **Run it now** → [QUICK_START.md](QUICK_START.md)
2. 👉 **Deploy online** → [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md)  
3. 👉 **Learn more** → [README.md](README.md)

---

**Welcome to VoltBench!** 🎓⚡

Happy learning and building! 🔌
