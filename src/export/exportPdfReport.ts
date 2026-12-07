import { jsPDF } from 'jspdf';
import type { ScopeBufferData } from '../components/ScopePanel';
import { COMPARISON_TASK, runRiscVsCiscComparison } from '../cpu/architectureModel';
import type { McuSnapshot } from '../cpu/types';
import { getPinWorldPos } from '../solver/dcSolver';
import { PARTS_BY_TYPE } from '../solver/partsCatalog';
import type {
  CircuitSchematic,
  FailureModeSetting,
  ProbeTarget,
  SimEvent,
  SolverResult,
  ThermalPartState,
} from '../solver/types';
import { formatSI } from '../solver/units';
import {
  computeGaugeMetrics,
  computeHealthSummary,
  computeLogicSummary,
  computePartsAndMeasurements,
  computeScopeSummary,
  DASHBOARD_WIDGET_DEFS,
  DashboardWidgetId,
  extractWatchRegisters,
} from './dashboardCapture';
import { computeSchematicBounds } from './exportImage';
import { collectMcuSourceArtifacts, sanitizeFilename, triggerBlobDownload } from './exportProject';

export interface PdfReportOptions {
  schematic: CircuitSchematic;
  projectName: string;
  studentName: string;
  solverResult: SolverResult | null;
  thermalStates: Record<string, ThermalPartState>;
  events: SimEvent[];
  scopeData: ScopeBufferData;
  probeTargets: ProbeTarget[];
  simTimeMs: number;
  failureMode: FailureModeSetting;
  enabledWidgets: DashboardWidgetId[];
  mcuSnapshots?: Record<string, McuSnapshot | undefined>;
  schematicPngDataUrl?: string | null;
  /** Optional explicit creation Date for 100% deterministic report bytes */
  createdDate?: Date;
  /** Optional explicit date label */
  dateStr?: string;
}

export interface PdfReportBuildResult {
  pdfBytes: Uint8Array;
  blob: Blob;
  pageCount: number;
  sections: string[];
  isEmptyCircuit: boolean;
}

function pdfText(s: string): string {
  return String(s ?? '')
    .replace(/Ω/g, 'ohm')
    .replace(/µ/g, 'u')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/β/g, 'beta')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [108, 59, 232];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function stableHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const block = `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  return `${block}${block}`.slice(0, 32).toUpperCase();
}

export function buildDeterministicPdfReport(opts: PdfReportOptions): PdfReportBuildResult {
  const createdDate = opts.createdDate ?? new Date('2026-01-01T00:00:00.000Z');
  const dateLabel =
    opts.dateStr ??
    createdDate.toISOString().slice(0, 10);

  const projectTitle = pdfText(opts.projectName.trim() || opts.schematic.name || 'Untitled Circuit');
  const studentTitle = pdfText(opts.studentName.trim() || opts.schematic.studentName?.trim() || 'Student');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
    putOnlyUsedFonts: true,
  });

  doc.setCreationDate(createdDate);
  doc.setProperties({
    title: `${projectTitle} - VoltBench Lab Report`,
    subject: 'Circuit Simulation, Telemetry, Waveforms, and Firmware Listing',
    author: studentTitle,
    creator: 'VoltBench Report Generator',
  });
  doc.setFileId(
    stableHashHex(
      `${projectTitle}|${studentTitle}|${dateLabel}|${opts.schematic.components.length}|${opts.schematic.wires.length}`
    )
  );

  const PAGE_W = 210;
  const PAGE_H = 297;
  const MARGIN = 14;
  const CONTENT_W = PAGE_W - MARGIN * 2; // 182 mm
  const TOP_Y = 20;
  const BOTTOM_Y = PAGE_H - 18; // 279 mm

  let y = TOP_Y;
  const sections: string[] = [];

  const ensureSpace = (neededMm: number, onNewPage?: () => void) => {
    if (y + neededMm > BOTTOM_Y) {
      doc.addPage();
      y = TOP_Y;
      onNewPage?.();
    }
  };

  const drawSectionHeading = (numStr: string, title: string) => {
    ensureSpace(14);
    sections.push(`${numStr}. ${title}`);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(27, 21, 48);
    doc.text(pdfText(`${numStr}. ${title}`), MARGIN, y);
    y += 1.8;
    doc.setDrawColor(228, 224, 240);
    doc.setLineWidth(0.35);
    doc.line(MARGIN, y, MARGIN + CONTENT_W, y);
    y += 4.5;
  };

  // --- Title Banner ---
  doc.setFillColor(246, 245, 251);
  doc.setDrawColor(228, 224, 240);
  doc.roundedRect(MARGIN, 12, CONTENT_W, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(27, 21, 48);
  doc.text(projectTitle, MARGIN + 4, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110, 106, 133);
  doc.text(
    pdfText(`Student: ${studentTitle}  |  Date: ${dateLabel}  |  Failure Mode: ${opts.failureMode}`),
    MARGIN + 4,
    26.5
  );
  doc.text(
    pdfText(
      `Sim Time: ${opts.simTimeMs.toFixed(3)} ms  |  Parts: ${opts.schematic.components.length}  |  Wires: ${opts.schematic.wires.length}  |  Events: ${opts.events.length}`
    ),
    MARGIN + 4,
    31.8
  );

  y = 42;

  const isEmptyCircuit = opts.schematic.components.length === 0;

  if (isEmptyCircuit) {
    sections.push('Empty Circuit Notice');
    doc.setFillColor(254, 249, 236);
    doc.setDrawColor(232, 163, 23);
    doc.roundedRect(MARGIN, y, CONTENT_W, 28, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(143, 95, 4);
    doc.text('Empty Circuit Notice', MARGIN + 4, y + 7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(27, 21, 48);
    const msgLines = doc.splitTextToSize(
      'This circuit contains zero components and zero wires. Place components from the Parts Palette, connect wires including a Ground reference, and run simulation to populate telemetry gauges, scope waveforms, parts tables, and MCU listings.',
      CONTENT_W - 8
    );
    doc.text(msgLines, MARGIN + 4, y + 13);
    y += 34;

    // Also include clean empty-state Failure Log & Parts summary so report stays structurally complete
    drawSectionHeading('01', 'Summary & Diagnostics');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(110, 106, 133);
    doc.text('Parts Table: 0 components placed.', MARGIN, y);
    y += 5;
    doc.text(
      opts.events.length > 0
        ? `Failure / Event Log (${opts.events.length} entries recorded):`
        : 'Failure Log: No events recorded on empty schematic.',
      MARGIN,
      y
    );
    y += 6;

    // Stamp header/footer and return valid single-page PDF
    stampHeadersAndFooters(doc, projectTitle, studentTitle, dateLabel);
    const arrayBuf = doc.output('arraybuffer');
    const pdfBytes = new Uint8Array(arrayBuf);
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    return {
      pdfBytes,
      blob,
      pageCount: doc.getNumberOfPages(),
      sections,
      isEmptyCircuit: true,
    };
  }

  // Compute structured summaries
  const health = computeHealthSummary(opts.schematic, opts.solverResult, opts.thermalStates);
  const gauges = computeGaugeMetrics(opts.schematic, opts.solverResult);
  const { partsRows, measuredRows } = computePartsAndMeasurements(
    opts.schematic,
    opts.solverResult,
    opts.thermalStates
  );
  const scopeSummary = computeScopeSummary(opts.scopeData, opts.probeTargets);
  const logicSummary = computeLogicSummary(opts.scopeData, opts.probeTargets);
  const mcuArtifacts = collectMcuSourceArtifacts(opts.schematic);

  // --- SECTION 1: DASHBOARD SNAPSHOT ---
  drawSectionHeading('01', 'Dashboard Snapshot');

  const enabledNames = DASHBOARD_WIDGET_DEFS.filter((w) =>
    opts.enabledWidgets.includes(w.id)
  ).map((w) => w.title);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(110, 106, 133);
  doc.text(
    pdfText(`Active Dashboard Widgets: ${enabledNames.length > 0 ? enabledNames.join(', ') : 'None selected'}`),
    MARGIN,
    y
  );
  y += 4.5;

  // 4-tile KPI Snapshot strip
  const tileW = (CONTENT_W - 6) / 4;
  const kpis = [
    {
      label: 'Circuit Health',
      value: health.statusLabel,
      sub: `${health.okCount} OK / ${health.failedCount} Failed`,
      accent:
        health.statusLabel === 'Faulted'
          ? [229, 72, 77]
          : health.statusLabel === 'Caution'
          ? [232, 163, 23]
          : [31, 169, 113],
    },
    {
      label: 'Peak Stress',
      value: `${(health.maxThermalRatio * 100).toFixed(0)}% Heat`,
      sub: health.hottestRef ? `Hottest: ${health.hottestRef}` : 'Cool',
      accent: health.maxThermalRatio >= 1 ? [229, 72, 77] : [108, 59, 232],
    },
    {
      label: 'Probes & Samples',
      value: `${opts.probeTargets.length} Ch`,
      sub: `${scopeSummary.sampleCount} samples`,
      accent: [108, 59, 232],
    },
    {
      label: 'MCU Cores',
      value: `${mcuArtifacts.length}`,
      sub:
        mcuArtifacts.length > 0
          ? mcuArtifacts.map((m) => `${m.ref}:${m.arch.toUpperCase()}`).join(', ')
          : 'Analog / Discrete',
      accent: [108, 59, 232],
    },
  ];

  kpis.forEach((k, idx) => {
    const x = MARGIN + idx * (tileW + 2);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(228, 224, 240);
    doc.roundedRect(x, y, tileW, 17, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 106, 133);
    doc.text(pdfText(k.label.toUpperCase()), x + 2.5, y + 4.8);

    doc.setFontSize(10.5);
    doc.setTextColor(k.accent[0], k.accent[1], k.accent[2]);
    doc.text(pdfText(k.value), x + 2.5, y + 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 106, 133);
    doc.text(pdfText(k.sub).slice(0, 26), x + 2.5, y + 14.8);
  });
  y += 21;

  // Top Voltage/Current Gauge bars in Dashboard Snapshot
  const topGauges = gauges.slice(0, 6);
  if (topGauges.length > 0) {
    ensureSpace(8 + topGauges.length * 6.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(27, 21, 48);
    doc.text('Top Voltage / Current / Load Gauges:', MARGIN, y);
    y += 4;

    for (const g of topGauges) {
      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(27, 21, 48);
      doc.text(
        pdfText(
          `${g.ref.padEnd(5)} V=${formatSI(g.voltageV, 'V').padEnd(8)} I=${formatSI(g.currentA, 'A').padEnd(9)} P=${formatSI(g.powerW, 'W').padEnd(8)} [${g.state}]`
        ),
        MARGIN,
        y + 3
      );

      // Horizontal gauge bar on right
      const barX = MARGIN + 122;
      const barW = 46;
      const fillPct = Math.max(0, Math.min(1, g.ratingPct / 100));
      doc.setFillColor(241, 239, 248);
      doc.rect(barX, y + 0.5, barW, 2.8, 'F');
      if (g.state === 'FAILED' || g.ratingPct > 100) doc.setFillColor(229, 72, 77);
      else if (g.ratingPct > 70) doc.setFillColor(232, 163, 23);
      else doc.setFillColor(31, 169, 113);
      if (fillPct > 0) doc.rect(barX, y + 0.5, barW * fillPct, 2.8, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(110, 106, 133);
      doc.text(`${g.ratingPct.toFixed(0)}%`, barX + barW + 2, y + 3);
      y += 5.5;
    }
    y += 2;
  }

  // Architecture quick note inside Dashboard Snapshot when enabled or MCU exists
  if (opts.enabledWidgets.includes('archStats') || mcuArtifacts.length > 0) {
    ensureSpace(14);
    const cmp = runRiscVsCiscComparison(
      COMPARISON_TASK.rv32iSource,
      COMPARISON_TASK.mcs51Source,
      1_000_000,
      '12t'
    );
    doc.setFillColor(250, 249, 253);
    doc.setDrawColor(228, 224, 240);
    doc.roundedRect(MARGIN, y, CONTENT_W, 11, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(108, 59, 232);
    doc.text('Architecture Benchmark (Sum 1..10 + 6x GPIO @ 1 MHz):', MARGIN + 3, y + 4.3);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(27, 21, 48);
    doc.text(
      pdfText(
        `RV32I RISC: ${cmp.rv32i.codeSizeBytes}B, ${cmp.rv32i.instructionCount} inst, ${cmp.rv32i.totalClockCycles} clk (CPI ${cmp.rv32i.cpi.toFixed(2)}) | 8051 CISC 12T: ${cmp.mcs51.codeSizeBytes}B, ${cmp.mcs51.instructionCount} inst, ${cmp.mcs51.rawCyclesOrMc} MC / ${cmp.mcs51.totalClockCycles} clk`
      ),
      MARGIN + 3,
      y + 8.8
    );
    y += 14;
  }

  // --- SECTION 2: SCHEMATIC DIAGRAM ---
  drawSectionHeading('02', 'Circuit Schematic');
  ensureSpace(64);
  const schBoxH = 58;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 224, 240);
  doc.roundedRect(MARGIN, y, CONTENT_W, schBoxH, 1.5, 1.5, 'FD');

  if (opts.schematicPngDataUrl && opts.schematicPngDataUrl.startsWith('data:image/png')) {
    try {
      const imgProps = doc.getImageProperties(opts.schematicPngDataUrl);
      const maxW = CONTENT_W - 4;
      const maxH = schBoxH - 4;
      const scale = Math.min(maxW / imgProps.width, maxH / imgProps.height);
      const drawW = imgProps.width * scale;
      const drawH = imgProps.height * scale;
      const dx = MARGIN + (CONTENT_W - drawW) / 2;
      const dy = y + (schBoxH - drawH) / 2;
      doc.addImage(opts.schematicPngDataUrl, 'PNG', dx, dy, drawW, drawH);
    } catch {
      drawVectorSchematic(doc, opts.schematic, MARGIN + 4, y + 4, CONTENT_W - 8, schBoxH - 8);
    }
  } else {
    drawVectorSchematic(doc, opts.schematic, MARGIN + 4, y + 4, CONTENT_W - 8, schBoxH - 8);
  }
  y += schBoxH + 5;

  // --- SECTION 3: OSCILLOSCOPE SNAPSHOT + LEGEND ---
  drawSectionHeading('03', 'Oscilloscope Snapshot & Measurements');
  ensureSpace(64);

  const plotW = CONTENT_W;
  const plotH = 42;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 224, 240);
  doc.rect(MARGIN, y, plotW, plotH, 'FD');

  // Grid lines (10 x 4 divisions)
  doc.setDrawColor(240, 238, 247);
  doc.setLineWidth(0.2);
  for (let gx = 1; gx < 10; gx++) {
    const px = MARGIN + (plotW * gx) / 10;
    doc.line(px, y, px, y + plotH);
  }
  for (let gy = 1; gy < 4; gy++) {
    const py = y + (plotH * gy) / 4;
    doc.line(MARGIN, py, MARGIN + plotW, py);
  }

  const times = opts.scopeData.times;
  if (times.length >= 2 && scopeSummary.channels.length > 0) {
    let minV = Infinity;
    let maxV = -Infinity;
    for (const ch of scopeSummary.channels) {
      if (ch.minV < minV) minV = ch.minV;
      if (ch.maxV > maxV) maxV = ch.maxV;
    }
    if (!Number.isFinite(minV) || !Number.isFinite(maxV) || maxV - minV < 0.5) {
      minV = Math.min(0, Number.isFinite(minV) ? minV - 0.5 : 0);
      maxV = Math.max(5, Number.isFinite(maxV) ? maxV + 0.5 : 5);
    } else {
      const padV = (maxV - minV) * 0.12;
      minV -= padV;
      maxV += padV;
    }

    const t0 = scopeSummary.tStartSec;
    const tSpan = Math.max(1e-9, scopeSummary.tEndSec - t0);

    for (const ch of scopeSummary.channels) {
      const arr = opts.scopeData.ch[ch.channel - 1];
      const [r, g, b] = hexToRgb(ch.color);
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(0.45);

      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < times.length; i++) {
        const t = times[i];
        if (t < t0 || t > scopeSummary.tEndSec) continue;
        const v = arr[i];
        if (!Number.isFinite(v)) continue;
        const px = MARGIN + ((t - t0) / tSpan) * plotW;
        const py = y + plotH - ((v - minV) / (maxV - minV)) * plotH;
        pts.push({ x: px, y: Math.max(y + 1, Math.min(y + plotH - 1, py)) });
      }
      // Decimate cleanly to max 220 segments for compact crisp vector paths
      const step = Math.max(1, Math.floor(pts.length / 220));
      for (let i = step; i < pts.length; i += step) {
        const prev = pts[i - step];
        const curr = pts[i];
        doc.line(prev.x, prev.y, curr.x, curr.y);
      }
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(110, 106, 133);
    doc.text(`${maxV.toFixed(2)}V`, MARGIN + 1.5, y + 3.5);
    doc.text(`${minV.toFixed(2)}V`, MARGIN + 1.5, y + plotH - 1.5);
    doc.text(
      `Window: ${(t0 * 1000).toFixed(2)} .. ${(scopeSummary.tEndSec * 1000).toFixed(2)} ms`,
      MARGIN + plotW - 46,
      y + plotH - 1.5
    );
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(110, 106, 133);
    doc.text(
      opts.probeTargets.length === 0
        ? 'No scope probes assigned. Right-click a wire or place a Scope Probe to record waveforms.'
        : 'No transient samples buffered in scope yet.',
      MARGIN + 4,
      y + plotH / 2
    );
  }
  y += plotH + 3.5;

  // Scope Legend
  if (scopeSummary.channels.length > 0) {
    ensureSpace(8 + scopeSummary.channels.length * 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(27, 21, 48);
    doc.text('Scope Channel Legend & Measurements:', MARGIN, y);
    y += 4;
    for (const ch of scopeSummary.channels) {
      const [r, g, b] = hexToRgb(ch.color);
      doc.setFillColor(r, g, b);
      doc.rect(MARGIN, y - 2.3, 3.2, 2.5, 'F');
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(27, 21, 48);
      const freqStr = ch.freqHz ? formatSI(ch.freqHz, 'Hz') : 'DC';
      const dutyStr = ch.dutyPct !== null ? `${ch.dutyPct.toFixed(1)}%` : '--';
      doc.text(
        pdfText(
          `CH${ch.channel} (${ch.label}): Min=${ch.minV.toFixed(2)}V  Max=${ch.maxV.toFixed(2)}V  Vpp=${ch.vppV.toFixed(2)}V  Vrms=${ch.vrmsV.toFixed(2)}V  Freq=${freqStr}  Duty=${dutyStr}`
        ),
        MARGIN + 5,
        y
      );
      y += 4.3;
    }
    y += 2;
  } else {
    y += 2;
  }

  // --- SECTION 4: LOGIC ANALYZER SNAPSHOT + LEGEND ---
  drawSectionHeading('04', 'Logic Analyzer Snapshot & Legend');
  const laneCount = Math.max(1, logicSummary.channels.length);
  const logicH = 8 + laneCount * 9;
  ensureSpace(logicH + 14);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(228, 224, 240);
  doc.rect(MARGIN, y, CONTENT_W, logicH, 'FD');

  if (times.length >= 2 && logicSummary.channels.length > 0) {
    const labelColW = 36;
    const waveX = MARGIN + labelColW;
    const waveW = CONTENT_W - labelColW - 3;
    const t0 = logicSummary.tStartSec;
    const tSpan = Math.max(1e-9, logicSummary.tEndSec - t0);

    logicSummary.channels.forEach((ch, idx) => {
      const laneTop = y + 4 + idx * 9;
      const yHigh = laneTop + 1.5;
      const yLow = laneTop + 6.5;
      const yMid = (yHigh + yLow) / 2;
      const [r, g, b] = hexToRgb(ch.color);

      doc.setFillColor(r, g, b);
      doc.rect(MARGIN + 2, laneTop + 2.2, 2.5, 2.5, 'F');
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(27, 21, 48);
      doc.text(pdfText(`CH${ch.channel} ${ch.label.slice(0, 11)}`), MARGIN + 6, laneTop + 4.8);

      const arr = opts.scopeData.ch[ch.channel - 1];
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(0.45);
      let prevPx = waveX;
      let prevPy = yLow;
      let started = false;
      const step = Math.max(1, Math.floor(times.length / 260));
      for (let i = 0; i < times.length; i += step) {
        const t = times[i];
        if (t < t0 || t > logicSummary.tEndSec) continue;
        const v = arr[i];
        const py = v >= logicSummary.vih ? yHigh : v <= logicSummary.vil ? yLow : yMid;
        const px = waveX + ((t - t0) / tSpan) * waveW;
        if (started) {
          doc.line(prevPx, prevPy, px, prevPy);
          if (Math.abs(py - prevPy) > 0.1) doc.line(px, prevPy, px, py);
        }
        prevPx = px;
        prevPy = py;
        started = true;
      }
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(110, 106, 133);
    doc.text('No digital probe waveforms captured.', MARGIN + 4, y + logicH / 2 + 1);
  }
  y += logicH + 3.5;

  // Logic Legend
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(27, 21, 48);
  doc.text(
    pdfText(
      `Logic Thresholds: VIL <= ${logicSummary.vil.toFixed(1)}V, VIH >= ${logicSummary.vih.toFixed(1)}V  |  Bus[CH4..CH1] = ${logicSummary.busHex}`
    ),
    MARGIN,
    y
  );
  y += 4;
  for (const ch of logicSummary.channels) {
    ensureSpace(5);
    doc.text(
      pdfText(
        `  CH${ch.channel} (${ch.label}): Current=${ch.level}  Rising=${ch.risingEdges}  Falling=${ch.fallingEdges}`
      ),
      MARGIN,
      y
    );
    y += 4;
  }
  y += 2;

  // --- SECTION 5: FAILURE LOG & DIAGNOSTICS ---
  drawSectionHeading('05', 'Failure Log & Pre-Run Diagnostics');
  const diagnostics = opts.solverResult?.diagnostics ?? [];
  if (health.faultItems.length === 0 && opts.events.length === 0 && diagnostics.length === 0) {
    ensureSpace(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(21, 132, 87);
    doc.text('No component failures, overloads, or solver warnings recorded.', MARGIN, y);
    y += 7;
  } else {
    for (const d of diagnostics) {
      ensureSpace(6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(229, 72, 77);
      doc.text(pdfText(`[DIAG ${d.severity.toUpperCase()}] ${d.message}`), MARGIN, y);
      y += 5;
    }
    for (const f of health.faultItems) {
      ensureSpace(6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(229, 72, 77);
      doc.text(pdfText(`[FAULT ${f.ref}] ${f.reason}`), MARGIN, y);
      y += 5;
    }
    if (opts.events.length > 0) {
      drawSimpleTable(
        doc,
        ['Time', 'Severity', 'Part', 'Event Details'],
        [20, 20, 18, 124],
        opts.events.slice(0, 60).map((evt) => [
          `${evt.simTimeMs.toFixed(3)}ms`,
          evt.severity.toUpperCase(),
          evt.componentRef ?? '-',
          pdfText(evt.message),
        ]),
        () => y,
        (ny) => {
          y = ny;
        },
        TOP_Y,
        BOTTOM_Y,
        MARGIN
      );
    }
  }

  // --- SECTION 6: PARTS TABLE (BOM & RATINGS) ---
  drawSectionHeading('06', 'Parts Table & Component Ratings');
  drawSimpleTable(
    doc,
    ['Ref', 'Component', 'Spec / Clock', 'Ratings', 'Health'],
    [16, 40, 44, 56, 26],
    partsRows.map((r) => [
      pdfText(r.ref),
      pdfText(r.partName),
      pdfText(r.spec),
      pdfText(r.ratings),
      pdfText(r.status),
    ]),
    () => y,
    (ny) => {
      y = ny;
    },
    TOP_Y,
    BOTTOM_Y,
    MARGIN
  );

  // --- SECTION 7: MEASURED RESULTS ---
  drawSectionHeading('07', 'Measured Electrical & Thermal Results');
  if (measuredRows.length === 0) {
    ensureSpace(8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(110, 106, 133);
    doc.text('No measurable non-ground parts available.', MARGIN, y);
    y += 6;
  } else {
    drawSimpleTable(
      doc,
      ['Ref', 'Component', 'Voltage', 'Current', 'Power', 'Usage', 'Thermal', 'State'],
      [14, 34, 24, 24, 24, 18, 18, 26],
      measuredRows.map((r) => [
        pdfText(r.ref),
        pdfText(r.partName),
        pdfText(r.voltage),
        pdfText(r.current),
        pdfText(r.power),
        pdfText(r.usagePct),
        pdfText(r.thermal),
        pdfText(r.state),
      ]),
      () => y,
      (ny) => {
        y = ny;
      },
      TOP_Y,
      BOTTOM_Y,
      MARGIN
    );
  }

  // --- SECTION 8: MCU ARCHITECTURE & CODE LISTING (WITH LINE NUMBERS & PAGINATION) ---
  if (mcuArtifacts.length > 0) {
    drawSectionHeading('08', 'MCU State & Firmware Code Listing');
    for (const mcu of mcuArtifacts) {
      const snap =
        opts.solverResult?.telemetry[mcu.componentId]?.mcu ??
        opts.mcuSnapshots?.[mcu.componentId];

      ensureSpace(18);
      doc.setFillColor(246, 245, 251);
      doc.setDrawColor(228, 224, 240);
      doc.roundedRect(MARGIN, y, CONTENT_W, 13, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(108, 59, 232);
      doc.text(
        pdfText(`${mcu.ref} (${mcu.arch.toUpperCase()}) - ${mcu.filename}`),
        MARGIN + 3,
        y + 5
      );

      doc.setFont('courier', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(27, 21, 48);
      const snapLine = snap
        ? `PC=0x${snap.pc.toString(16).padStart(4, '0').toUpperCase()}  Cycles=${snap.cycles}  Code=${snap.codeSizeBytes ?? '--'}B  State=${
            snap.brownOut ? 'BOR' : snap.sleeping ? 'SLEEP' : snap.halted ? 'HALT' : 'RUN'
          }`
        : 'MCU snapshot unavailable (not yet stepped)';
      doc.text(pdfText(snapLine), MARGIN + 3, y + 10.2);
      y += 15;

      const watchRegs = extractWatchRegisters(snap);
      if (watchRegs.length > 0) {
        ensureSpace(7);
        const regText = watchRegs
          .map(
            (r) =>
              `${r.alias ?? r.name}=0x${(r.value >>> 0)
                .toString(16)
                .padStart(r.widthBits / 4, '0')
                .toUpperCase()}`
          )
          .join('  ');
        const wrappedReg = doc.splitTextToSize(pdfText(`Registers: ${regText}`), CONTENT_W);
        doc.setFont('courier', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(110, 106, 133);
        doc.text(wrappedReg, MARGIN, y + 2);
        y += wrappedReg.length * 3.8 + 2;
      }

      // Line-numbered source listing with exact multi-page pagination
      const rawLines = mcu.source.split(/\r?\n/);
      const lineH = 4.0;

      const printCodeContinuationHeader = () => {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(110, 106, 133);
        doc.text(pdfText(`${mcu.ref} (${mcu.filename}) - continued`), MARGIN, y);
        y += 4;
      };

      for (let i = 0; i < rawLines.length; i++) {
        const lineNumStr = String(i + 1).padStart(3, '0');
        const codeStr = pdfText(rawLines[i]).slice(0, 96);
        ensureSpace(lineH + 1, printCodeContinuationHeader);

        // Subtle alternating line tint
        if (i % 2 === 0) {
          doc.setFillColor(250, 249, 253);
          doc.rect(MARGIN, y - 2.9, CONTENT_W, lineH, 'F');
        }
        doc.setFont('courier', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(110, 106, 133);
        doc.text(`${lineNumStr} |`, MARGIN + 1.5, y);

        doc.setTextColor(27, 21, 48);
        doc.text(codeStr, MARGIN + 12, y);
        y += lineH;
      }
      y += 4;
    }
  }

  stampHeadersAndFooters(doc, projectTitle, studentTitle, dateLabel);

  const arrayBuf = doc.output('arraybuffer');
  const pdfBytes = new Uint8Array(arrayBuf);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  return {
    pdfBytes,
    blob,
    pageCount: doc.getNumberOfPages(),
    sections,
    isEmptyCircuit: false,
  };
}

function drawVectorSchematic(
  doc: jsPDF,
  schematic: CircuitSchematic,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const b = computeSchematicBounds(schematic);
  const bw = Math.max(1, b.maxX - b.minX);
  const bh = Math.max(1, b.maxY - b.minY);
  const scale = Math.min(w / bw, h / bh);
  const ox = x + (w - bw * scale) / 2;
  const oy = y + (h - bh * scale) / 2;
  const mapX = (wx: number) => ox + (wx - b.minX) * scale;
  const mapY = (wy: number) => oy + (wy - b.minY) * scale;

  doc.setDrawColor(31, 169, 113);
  doc.setLineWidth(0.35);
  for (const wire of schematic.wires) {
    for (let i = 0; i < wire.points.length - 1; i++) {
      doc.line(
        mapX(wire.points[i].x),
        mapY(wire.points[i].y),
        mapX(wire.points[i + 1].x),
        mapY(wire.points[i + 1].y)
      );
    }
  }

  for (const c of schematic.components) {
    const def = PARTS_BY_TYPE[c.type];
    const isMcu = c.type === 'rv32i_mcu' || c.type === 'mcs51_mcu';
    const boxW = (isMcu ? 92 : 48) * scale;
    const boxH = (isMcu ? 108 : 26) * scale;
    const cx = mapX(c.x);
    const cy = mapY(c.y);

    if (def) {
      doc.setDrawColor(110, 106, 133);
      doc.setLineWidth(0.25);
      for (const p of def.pins) {
        const wp = getPinWorldPos(c, p);
        doc.line(cx, cy, mapX(wp.x), mapY(wp.y));
      }
    }

    if (c.failed) {
      doc.setFillColor(253, 242, 242);
      doc.setDrawColor(229, 72, 77);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(27, 21, 48);
    }
    doc.setLineWidth(0.35);
    doc.rect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(5.5, Math.min(8, 9 * scale)));
    doc.setTextColor(c.failed ? 229 : 27, c.failed ? 72 : 21, c.failed ? 77 : 48);
    doc.text(pdfText(c.ref), cx, cy + 1, { align: 'center' });
  }
}

function drawSimpleTable(
  doc: jsPDF,
  headers: string[],
  widths: number[],
  rows: string[][],
  getY: () => number,
  setY: (val: number) => void,
  topY: number,
  bottomY: number,
  margin: number
): void {
  const rowH = 5.4;
  const totalW = widths.reduce((a, b) => a + b, 0);

  const renderHeader = () => {
    let curY = getY();
    if (curY + rowH * 2 > bottomY) {
      doc.addPage();
      curY = topY;
      setY(curY);
    }
    doc.setFillColor(246, 245, 251);
    doc.setDrawColor(228, 224, 240);
    doc.rect(margin, curY, totalW, rowH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(110, 106, 133);
    let x = margin;
    for (let i = 0; i < headers.length; i++) {
      doc.text(pdfText(headers[i]), x + 1.5, curY + 3.7);
      x += widths[i];
    }
    setY(curY + rowH);
  };

  renderHeader();

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    let curY = getY();
    if (curY + rowH > bottomY) {
      doc.addPage();
      setY(topY);
      renderHeader();
      curY = getY();
    }
    doc.setFillColor(rIdx % 2 === 1 ? 250 : 255, rIdx % 2 === 1 ? 249 : 255, rIdx % 2 === 1 ? 253 : 255);
    doc.setDrawColor(241, 239, 248);
    doc.rect(margin, curY, totalW, rowH, 'FD');

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(27, 21, 48);
    let x = margin;
    for (let cIdx = 0; cIdx < widths.length; cIdx++) {
      const cell = pdfText(rows[rIdx][cIdx] ?? '');
      const maxChars = Math.max(4, Math.floor((widths[cIdx] - 2.5) / 1.52));
      const trimmed = cell.length > maxChars ? `${cell.slice(0, maxChars - 2)}..` : cell;
      doc.text(trimmed, x + 1.5, curY + 3.7);
      x += widths[cIdx];
    }
    setY(curY + rowH);
  }
  setY(getY() + 4);
}

function stampHeadersAndFooters(
  doc: jsPDF,
  projectTitle: string,
  studentTitle: string,
  dateLabel: string
): void {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (p > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(110, 106, 133);
      doc.text(pdfText(`VoltBench Lab Report - ${projectTitle}`), 14, 12);
      doc.setDrawColor(228, 224, 240);
      doc.line(14, 14, 196, 14);
    }
    doc.setDrawColor(228, 224, 240);
    doc.line(14, 283, 196, 283);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 106, 133);
    doc.text(pdfText(`${studentTitle}  |  ${dateLabel}`), 14, 288);
    doc.text(`Page ${p} of ${totalPages}`, 196, 288, { align: 'right' });
  }
}

export function exportPdfReport(opts: PdfReportOptions): PdfReportBuildResult {
  const built = buildDeterministicPdfReport(opts);
  triggerBlobDownload(
    built.blob,
    `${sanitizeFilename(opts.projectName || opts.schematic.name)}_report.pdf`
  );
  return built;
}
