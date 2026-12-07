import type { CircuitSchematic } from '../solver/types';
import { validateProjectJson } from '../state/projectModel';

export function sanitizeFilename(name: string): string {
  return (name || 'circuit')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'circuit';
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

export function downloadProjectJson(schematic: CircuitSchematic): void {
  const json = JSON.stringify(schematic, null, 2);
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
