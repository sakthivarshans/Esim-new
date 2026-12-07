const SI_PREFIXES: Record<string, number> = {
  f: 1e-15,
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  'µ': 1e-6,
  m: 1e-3,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
};

/**
 * Parses engineering strings like "4.7k", "100n", "10u", "2.2M", "330", "500mA", "5V".
 * Note: 'M' is Mega (1e6), 'm' is milli (1e-3). Trailing unit letters (V, A, W, Ω, ohm, Hz, F, H) are stripped.
 */
export function parseSIValue(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;

  // Strip common unit suffixes at the end (case-insensitive except keeping prefix M vs m intact)
  s = s.replace(/\s*(ohms?|ohm|Ω|V|A|W|Hz|F|H|s)\s*$/i, '').trim();
  // Also handle e.g. "10kΩ" -> after stripping Ω it is "10k"
  if (!s) return null;

  // Check if plain number / scientific notation
  const plain = Number(s);
  if (Number.isFinite(plain) && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) {
    return plain;
  }

  // Check suffix prefix
  const match = s.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([fpnuµmkKMGT])$/);
  if (match) {
    const num = Number(match[1]);
    const mult = SI_PREFIXES[match[2]];
    if (Number.isFinite(num) && mult !== undefined) {
      return num * mult;
    }
  }

  // Check RKM notation like "4k7" or "2R2" or "4M7"
  const rkm = s.match(/^(\d+)([RrkmKMµu])(\d+)$/);
  if (rkm) {
    const whole = rkm[1];
    const sep = rkm[2];
    const frac = rkm[3];
    const val = Number(`${whole}.${frac}`);
    if (sep === 'R' || sep === 'r') return val;
    const mult = SI_PREFIXES[sep];
    if (mult !== undefined) return val * mult;
  }

  return null;
}

export function formatSI(value: number, unit: string, precision = 3): string {
  if (!Number.isFinite(value)) return `— ${unit}`.trim();
  const abs = Math.abs(value);
  if (abs === 0) return `0 ${unit}`.trim();

  const tiers: [number, string][] = [
    [1e9, 'G'],
    [1e6, 'M'],
    [1e3, 'k'],
    [1, ''],
    [1e-3, 'm'],
    [1e-6, 'µ'],
    [1e-9, 'n'],
    [1e-12, 'p'],
  ];

  for (const [scale, prefix] of tiers) {
    if (abs >= scale * 0.9995) {
      const scaled = value / scale;
      const absScaled = Math.abs(scaled);
      let decimals = precision - 1;
      if (absScaled >= 100) decimals = Math.max(0, precision - 3);
      else if (absScaled >= 10) decimals = Math.max(0, precision - 2);
      else decimals = Math.max(0, precision - 1);
      // Keep clean fixed formatting without awkward trailing zeroes only when integer-ish, or keep consistent precision
      const formatted = Number(scaled.toFixed(decimals)).toString();
      return `${formatted} ${prefix}${unit}`.trim();
    }
  }

  return `${value.toExponential(2)} ${unit}`.trim();
}

export function formatSIMeter(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `--- ${unit}`;
  const abs = Math.abs(value);
  if (abs < 1e-12) return `0.000 ${unit}`;
  if (abs >= 1000) return `${(value / 1000).toFixed(3)} k${unit}`;
  if (abs >= 1) return `${value.toFixed(3)} ${unit}`;
  if (abs >= 1e-3) return `${(value * 1e3).toFixed(2)} m${unit}`;
  if (abs >= 1e-6) return `${(value * 1e6).toFixed(1)} µ${unit}`;
  return `${(value * 1e9).toFixed(1)} n${unit}`;
}
