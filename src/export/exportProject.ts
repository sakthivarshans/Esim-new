import type { CircuitSchematic, ComponentInstance } from '../solver/types';
import { validateProjectJson } from '../state/projectModel';

export function sanitizeFilename(name: string): string {
  return (
    (name || 'circuit')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'circuit'
  );
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function serializeValidatedProjectJson(schematic: CircuitSchematic): string {
  const json = JSON.stringify(schematic, null, 2);
  const check = validateProjectJson(json);
  if (!check.ok) {
    throw new Error(`Project serialization validation failed: ${check.error}`);
  }
  return json;
}

export function downloadProjectJson(schematic: CircuitSchematic): void {
  const json = serializeValidatedProjectJson(schematic);
  const blob = new Blob([json], { type: 'application/json' });
  triggerBlobDownload(blob, `${sanitizeFilename(schematic.name)}.json`);
}

export async function readAndValidateProjectFile(
  file: File
): Promise<{ ok: true; schematic: CircuitSchematic } | { ok: false; error: string }> {
  try {
    const text = await file.text();
    return validateProjectJson(text);
  } catch (err) {
    return {
      ok: false,
      error: `Failed to read file: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}

export interface McuSourceArtifact {
  componentId: string;
  ref: string;
  arch: 'rv32i' | 'mcs51';
  filename: string;
  source: string;
}

export function collectMcuSourceArtifacts(
  schematic: CircuitSchematic
): McuSourceArtifact[] {
  const artifacts: McuSourceArtifact[] = [];
  for (const c of schematic.components) {
    if (c.type !== 'rv32i_mcu' && c.type !== 'mcs51_mcu') continue;
    const arch = c.type === 'rv32i_mcu' ? 'rv32i' : 'mcs51';
    const ext = arch === 'rv32i' ? 's' : 'asm';
    const source = String(c.props.program ?? '');
    artifacts.push({
      componentId: c.id,
      ref: c.ref,
      arch,
      filename: `${sanitizeFilename(c.ref)}_${arch}.${ext}`,
      source,
    });
  }
  return artifacts;
}

export function downloadMcuSourceCode(comp: ComponentInstance): void {
  const arch = comp.type === 'rv32i_mcu' ? 'rv32i' : 'mcs51';
  const ext = arch === 'rv32i' ? 's' : 'asm';
  const source = String(comp.props.program ?? '');
  const blob = new Blob([source], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFilename(comp.ref)}_${arch}.${ext}`);
}

export function exportAllMcuSourceCode(schematic: CircuitSchematic): number {
  const items = collectMcuSourceArtifacts(schematic);
  for (const item of items) {
    const blob = new Blob([item.source], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, item.filename);
  }
  return items.length;
}
