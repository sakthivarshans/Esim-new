import JSZip from 'jszip';
import { buildExportPngBlob, buildExportSvgString, blobToDataUrl } from './exportImage';
import { buildDeterministicPdfReport, PdfReportOptions } from './exportPdfReport';
import {
  collectMcuSourceArtifacts,
  sanitizeFilename,
  serializeValidatedProjectJson,
  triggerBlobDownload,
} from './exportProject';

export interface ExportAllZipOptions extends Omit<PdfReportOptions, 'schematicPngDataUrl'> {
  svgViewportElement: SVGSVGElement | null;
  overlays?: {
    voltage: boolean;
    current: boolean;
    values: boolean;
    light: boolean;
    health: boolean;
  };
}

export interface ExportZipBuildResult {
  zipBytes: Uint8Array;
  blob: Blob;
  entries: string[];
  pdfPageCount: number;
}

export async function buildExportAllZip(
  opts: ExportAllZipOptions
): Promise<ExportZipBuildResult> {
  const fixedDate = opts.createdDate ?? new Date('2026-01-01T00:00:00.000Z');
  const dateStr = opts.dateStr ?? fixedDate.toISOString().slice(0, 10);
  const slug = sanitizeFilename(opts.projectName || opts.schematic.name);
  const zip = new JSZip();
  const entries: string[] = [];

  const addFile = (path: string, data: string | Uint8Array) => {
    zip.file(path, data, { date: fixedDate });
    entries.push(path);
  };

  // 1. Validated project JSON
  const projectJson = serializeValidatedProjectJson({
    ...opts.schematic,
    name: opts.projectName || opts.schematic.name,
    studentName: opts.studentName,
  });
  addFile(`${slug}.json`, projectJson);

  // 2. Standalone SVG
  const { svgString } = buildExportSvgString({
    schematic: opts.schematic,
    projectName: opts.projectName,
    studentName: opts.studentName,
    svgViewportElement: opts.svgViewportElement,
    overlays: opts.overlays,
    dateStr,
  });
  addFile(`${slug}_schematic.svg`, svgString);

  // 3. Optional 2x PNG when browser canvas rasterizer is available
  let schematicPngDataUrl: string | null = null;
  if (typeof document !== 'undefined' && typeof Image !== 'undefined' && typeof URL !== 'undefined') {
    try {
      const { blob: pngBlob } = await buildExportPngBlob({
        schematic: opts.schematic,
        projectName: opts.projectName,
        studentName: opts.studentName,
        svgViewportElement: opts.svgViewportElement,
        overlays: opts.overlays,
        dateStr,
      });
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
      addFile(`${slug}_schematic_2x.png`, pngBytes);
      schematicPngDataUrl = await blobToDataUrl(pngBlob);
    } catch {
      // Fallback safely when headless / no 2D canvas
    }
  }

  // 4. MCU Assembly Source Files
  const mcuSources = collectMcuSourceArtifacts(opts.schematic);
  for (const mcu of mcuSources) {
    addFile(`firmware/${mcu.filename}`, mcu.source);
  }

  // 5. Full Deterministic PDF Report
  const pdf = buildDeterministicPdfReport({
    ...opts,
    schematicPngDataUrl,
    createdDate: fixedDate,
    dateStr,
  });
  addFile(`${slug}_report.pdf`, pdf.pdfBytes);

  // 6. Manifest summary
  const manifestLines = [
    `VoltBench Export Archive`,
    `Project: ${opts.projectName || opts.schematic.name}`,
    `Student: ${opts.studentName || 'Student'}`,
    `Date: ${dateStr}`,
    `Components: ${opts.schematic.components.length}`,
    `Wires: ${opts.schematic.wires.length}`,
    `MCU Programs: ${mcuSources.length}`,
    `PDF Pages: ${pdf.pageCount}`,
    ``,
    `Included Files:`,
    ...entries.map((e) => `  - ${e}`),
    `  - manifest.txt`,
  ];
  addFile('manifest.txt', manifestLines.join('\n'));

  const zipBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const ab = new ArrayBuffer(zipBytes.byteLength);
  new Uint8Array(ab).set(zipBytes);
  const blob = new Blob([ab], { type: 'application/zip' });

  return {
    zipBytes,
    blob,
    entries,
    pdfPageCount: pdf.pageCount,
  };
}

export async function exportAllZipBundle(
  opts: ExportAllZipOptions
): Promise<ExportZipBuildResult> {
  const built = await buildExportAllZip(opts);
  const slug = sanitizeFilename(opts.projectName || opts.schematic.name);
  triggerBlobDownload(built.blob, `${slug}_export_all.zip`);
  return built;
}
