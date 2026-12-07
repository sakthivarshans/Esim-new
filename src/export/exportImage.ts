import { getPinWorldPos } from '../solver/dcSolver';
import { PARTS_BY_TYPE } from '../solver/partsCatalog';
import type { CircuitSchematic } from '../solver/types';
import { sanitizeFilename, triggerBlobDownload } from './exportProject';

export interface ExportImageOptions {
  schematic: CircuitSchematic;
  projectName: string;
  studentName: string;
  svgViewportElement: SVGSVGElement | null;
  dateStr?: string;
  overlays?: {
    voltage: boolean;
    current: boolean;
    values: boolean;
    light: boolean;
    health: boolean;
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function computeSchematicBounds(schematic: CircuitSchematic): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (schematic.components.length === 0 && schematic.wires.length === 0) {
    return { minX: 0, minY: 0, maxX: 600, maxY: 400 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const c of schematic.components) {
    minX = Math.min(minX, c.x - 75);
    maxX = Math.max(maxX, c.x + 75);
    minY = Math.min(minY, c.y - 65);
    maxY = Math.max(maxY, c.y + 65);
    const def = PARTS_BY_TYPE[c.type];
    if (def) {
      for (const p of def.pins) {
        const wp = getPinWorldPos(c, p);
        minX = Math.min(minX, wp.x - 20);
        maxX = Math.max(maxX, wp.x + 20);
        minY = Math.min(minY, wp.y - 20);
        maxY = Math.max(maxY, wp.y + 20);
      }
    }
  }
  for (const w of schematic.wires) {
    for (const pt of w.points) {
      minX = Math.min(minX, pt.x - 20);
      maxX = Math.max(maxX, pt.x + 20);
      minY = Math.min(minY, pt.y - 20);
      maxY = Math.max(maxY, pt.y + 20);
    }
  }

  return {
    minX: Math.floor(minX),
    minY: Math.floor(minY),
    maxX: Math.ceil(maxX),
    maxY: Math.ceil(maxY),
  };
}

function renderFallbackSchematicInner(schematic: CircuitSchematic): string {
  if (schematic.components.length === 0 && schematic.wires.length === 0) {
    return `<g>
      <text x="300" y="195" text-anchor="middle" font-size="15" font-weight="600" fill="#6E6A85">Empty Schematic</text>
      <text x="300" y="218" text-anchor="middle" font-size="11" fill="#6E6A85">No components or wires placed.</text>
    </g>`;
  }

  const wirePaths = schematic.wires
    .map((w) => {
      if (w.points.length < 2) return '';
      const d = w.points
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
        .join(' ');
      return `<path d="${d}" fill="none" stroke="#1FA971" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join('\n');

  const compNodes = schematic.components
    .map((c) => {
      const def = PARTS_BY_TYPE[c.type];
      const pins = def
        ? def.pins
            .map((p) => {
              const wp = getPinWorldPos(c, p);
              return `<line x1="${c.x}" y1="${c.y}" x2="${wp.x}" y2="${wp.y}" stroke="#6E6A85" stroke-width="1.2" />
                      <circle cx="${wp.x}" cy="${wp.y}" r="2.5" fill="#1B1530" />`;
            })
            .join('')
        : '';
      const isMcu = c.type === 'rv32i_mcu' || c.type === 'mcs51_mcu';
      const w = isMcu ? 96 : 52;
      const h = isMcu ? 110 : 28;
      const stroke = c.failed ? '#E5484D' : '#1B1530';
      const fill = c.failed ? '#FDF2F2' : '#FFFFFF';
      return `<g>
        ${pins}
        <rect x="${c.x - w / 2}" y="${c.y - h / 2}" width="${w}" height="${h}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1.6" />
        <text x="${c.x}" y="${c.y + 4}" text-anchor="middle" font-size="10" font-weight="600" fill="${stroke}">${escapeXml(c.ref)}</text>
      </g>`;
    })
    .join('\n');

  return `<g>${wirePaths}${compNodes}</g>`;
}

/**
 * Builds a standalone SVG string with crisp styling, active overlays, and a bottom engineering title strip.
 */
export function buildExportSvgString(opts: ExportImageOptions): {
  svgString: string;
  width: number;
  height: number;
} {
  const { schematic, projectName, studentName, svgViewportElement, overlays } = opts;
  const bounds = computeSchematicBounds(schematic);
  const contentW = Math.max(480, bounds.maxX - bounds.minX);
  const contentH = Math.max(280, bounds.maxY - bounds.minY);
  const pad = 28;
  const legendH = overlays?.voltage ? 28 : 0;
  const stripH = 54;
  const totalW = contentW + pad * 2;
  const totalH = contentH + pad * 2 + legendH + stripH;

  let innerMarkup = '';
  if (svgViewportElement && typeof XMLSerializer !== 'undefined') {
    const contentLayer = svgViewportElement.querySelector('[data-export-layer="true"]');
    if (contentLayer) {
      const clone = contentLayer.cloneNode(true) as SVGGElement;
      clone.removeAttribute('transform');
      clone.querySelectorAll('[data-no-export="true"]').forEach((el) => el.remove());
      innerMarkup = new XMLSerializer().serializeToString(clone);
    }
  }
  if (!innerMarkup) {
    innerMarkup = renderFallbackSchematicInner(schematic);
  }

  const dateStr =
    opts.dateStr ??
    new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  const titleText = escapeXml(projectName.trim() || schematic.name || 'Untitled Circuit');
  const studentText = escapeXml(studentName.trim() || 'Student');

  const voltageLegendMarkup = overlays?.voltage
    ? `<g transform="translate(20, ${totalH - stripH - legendH})">
      <text x="0" y="17" font-size="10" font-weight="600" letter-spacing="0.06em" fill="#6E6A85">NET VOLTAGE</text>
      <rect x="90" y="9" width="8" height="8" rx="2" fill="#1B1530" /><text x="102" y="17" font-size="10" class="font-mono-num" fill="#1B1530">0V</text>
      <rect x="132" y="9" width="8" height="8" rx="2" fill="#0284C7" /><text x="144" y="17" font-size="10" class="font-mono-num" fill="#1B1530">≤1.5V</text>
      <rect x="192" y="9" width="8" height="8" rx="2" fill="#1FA971" /><text x="204" y="17" font-size="10" class="font-mono-num" fill="#1B1530">≤3.6V</text>
      <rect x="252" y="9" width="8" height="8" rx="2" fill="#6C3BE8" /><text x="264" y="17" font-size="10" class="font-mono-num" fill="#1B1530">≤6V</text>
      <rect x="302" y="9" width="8" height="8" rx="2" fill="#D97706" /><text x="314" y="17" font-size="10" class="font-mono-num" fill="#1B1530">≤15V</text>
      <rect x="358" y="9" width="8" height="8" rx="2" fill="#E5484D" /><text x="370" y="17" font-size="10" class="font-mono-num" fill="#1B1530">&gt;15V</text>
    </g>`
    : '';

  const svgString = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <defs>
    <style>
      text { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
      .font-mono-num { font-family: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; }
    </style>
  </defs>
  <rect x="0" y="0" width="${totalW}" height="${totalH}" fill="#FFFFFF" />
  <rect x="0.5" y="0.5" width="${totalW - 1}" height="${totalH - 1}" fill="none" stroke="#E4E0F0" stroke-width="1" />
  <svg x="${pad}" y="${pad}" width="${contentW}" height="${contentH}" viewBox="${bounds.minX} ${bounds.minY} ${contentW} ${contentH}">
    ${innerMarkup}
  </svg>
  ${voltageLegendMarkup}
  <g transform="translate(0, ${totalH - stripH})">
    <rect x="0" y="0" width="${totalW}" height="${stripH}" fill="#F6F5FB" />
    <line x1="0" y1="0" x2="${totalW}" y2="0" stroke="#E4E0F0" stroke-width="1" />
    <text x="20" y="23" font-size="10" font-weight="600" letter-spacing="0.08em" fill="#6E6A85">PROJECT</text>
    <text x="20" y="40" font-size="13" font-weight="600" fill="#1B1530">${titleText}</text>
    <text x="${Math.round(totalW * 0.52)}" y="23" font-size="10" font-weight="600" letter-spacing="0.08em" fill="#6E6A85">STUDENT</text>
    <text x="${Math.round(totalW * 0.52)}" y="40" font-size="13" font-weight="500" fill="#1B1530">${studentText}</text>
    <text x="${totalW - 20}" y="23" text-anchor="end" font-size="10" font-weight="600" letter-spacing="0.08em" fill="#6E6A85">DATE</text>
    <text x="${totalW - 20}" y="40" text-anchor="end" font-size="12" class="font-mono-num" fill="#1B1530">${escapeXml(dateStr)}</text>
  </g>
</svg>`;

  return { svgString, width: totalW, height: totalH };
}

export function exportCircuitSvg(opts: ExportImageOptions): void {
  const { svgString } = buildExportSvgString(opts);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFilename(opts.projectName || opts.schematic.name)}.svg`);
}

export async function buildExportPngBlob(opts: ExportImageOptions): Promise<{
  blob: Blob;
  width: number;
  height: number;
}> {
  const { svgString, width, height } = buildExportSvgString(opts);
  const scale = 2;
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize SVG schematic'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG encoding failed'));
      }, 'image/png');
    });

    return { blob: pngBlob, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportCircuitPng(opts: ExportImageOptions): Promise<void> {
  const { blob } = await buildExportPngBlob(opts);
  triggerBlobDownload(
    blob,
    `${sanitizeFilename(opts.projectName || opts.schematic.name)}_2x.png`
  );
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to convert blob to Data URL'));
    reader.readAsDataURL(blob);
  });
}
