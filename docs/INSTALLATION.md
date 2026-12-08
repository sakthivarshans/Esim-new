# Installation Guide - VoltBench Simulator

## System Requirements

- **Node.js**: v18 or higher
- **npm**: v9 or higher (or bun as alternative)
- **RAM**: 2GB minimum
- **Disk Space**: 500MB for installation
- **Browser**: Chrome, Firefox, Safari, or Edge (modern versions)

## Step-by-Step Installation

### 1. Prerequisites Check

```bash
# Check Node.js version
node --version

# Check npm version
npm --version
```

Both should return version numbers. If not, install Node.js from https://nodejs.org/

### 2. Clone or Download Repository

```bash
# Navigate to your working directory
cd /path/to/projects

# Clone from GitHub
git clone https://github.com/sakthivarshans/Esim-new.git

# Navigate into project
cd Esim-new
```

### 3. Install Dependencies

```bash
# Using npm (recommended)
npm install

# OR using bun (faster alternative)
bun install
```

This downloads all required packages (~300MB). Takes 2-5 minutes depending on internet speed.

### 4. Start Development Server

```bash
# Using npm
npm run dev

# Using bun
bun run dev
```

You should see output like:
```
VITE v8.4.1  ready in XXX ms

➜  Local:   http://localhost:3000/
➜  press h to show help
```

### 5. Open in Browser

Automatically opens http://localhost:3000, or manually navigate to it.

---

## Production Build

For deployment or distribution:

```bash
# Create production build
npm run build

# Output goes to dist/ folder
# Ready for web hosting or Vercel deployment
```

---

## Troubleshooting Installation

### "npm: command not found"
- Node.js not installed correctly
- Restart terminal after installation
- Check PATH environment variable

### "Port 3000 already in use"
```bash
# Use a different port
npm run dev -- --port 3001
```

### "node_modules errors"
```bash
# Clear and reinstall
rm -rf node_modules package-lock.json
npm install
```

### Installation very slow
- Check internet connection
- Try using bun: `bun install` (much faster)
- Clear npm cache: `npm cache clean --force`

---

## Verification

After installation, verify everything works:

1. Open http://localhost:3000
2. You should see VoltBench interface
3. Click "Learn" → Lesson 1 to test
4. Try building a simple circuit
5. Run simulation (F5 key)

If all steps work, installation is complete! ✅
