import { getPinWorldPos } from '../solver/dcSolver';
import { getDefaultProps, PARTS_BY_TYPE } from '../solver/partsCatalog';
import type {
  CircuitSchematic,
  ComponentInstance,
  PartType,
  WireInstance,
  WirePoint,
} from '../solver/types';

export const GRID_SIZE = 10;

export function snapToGrid(val: number): number {
  return Math.round(val / GRID_SIZE) * GRID_SIZE;
}

export function snapPoint(p: WirePoint): WirePoint {
  return { x: snapToGrid(p.x), y: snapToGrid(p.y) };
}

let uidCounter = 1;
export function createUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${(uidCounter++).toString(36)}`;
}

export function generateNextRef(type: PartType, components: ComponentInstance[]): string {
  const def = PARTS_BY_TYPE[type];
  const prefix = def.refPrefix;
  const used = new Set<number>();
  const re = new RegExp(`^${prefix}(\\d+)$`);
  for (const c of components) {
    const m = c.ref.match(re);
    if (m) {
      used.add(Number(m[1]));
    }
  }
  let idx = 1;
  while (used.has(idx)) idx++;
  return `${prefix}${idx}`;
}

export function createComponentInstance(
  type: PartType,
  x: number,
  y: number,
  existing: ComponentInstance[]
): ComponentInstance {
  return {
    id: createUid('c'),
    type,
    ref: generateNextRef(type, existing),
    x: snapToGrid(x),
    y: snapToGrid(y),
    rotation: 0,
    flipX: false,
    flipY: false,
    props: getDefaultProps(type),
  };
}

/**
 * Computes a clean orthogonal polyline between two snapped points.
 */
export function routeOrthogonal(
  a: WirePoint,
  b: WirePoint,
  horizontalFirst = true
): WirePoint[] {
  const p1 = snapPoint(a);
  const p2 = snapPoint(b);
  if (p1.x === p2.x && p1.y === p2.y) return [p1, p2];
  if (p1.x === p2.x || p1.y === p2.y) return [p1, p2];

  if (horizontalFirst) {
    return [p1, { x: p2.x, y: p1.y }, p2];
  }
  return [p1, { x: p1.x, y: p2.y }, p2];
}

export function simplifyOrthogonalPoints(pts: WirePoint[]): WirePoint[] {
  if (pts.length <= 2) return pts;
  const out: WirePoint[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1];
    const curr = pts[i];
    if (prev.x === curr.x && prev.y === curr.y) continue;
    if (out.length >= 2) {
      const pp = out[out.length - 2];
      // Remove collinear middle point
      if ((pp.x === prev.x && prev.x === curr.x) || (pp.y === prev.y && prev.y === curr.y)) {
        out[out.length - 1] = curr;
        continue;
      }
    }
    out.push(curr);
  }
  return out;
}

export function pointHitsSegment(p: WirePoint, a: WirePoint, b: WirePoint, tol = 5): boolean {
  const minX = Math.min(a.x, b.x) - tol;
  const maxX = Math.max(a.x, b.x) + tol;
  const minY = Math.min(a.y, b.y) - tol;
  const maxY = Math.max(a.y, b.y) + tol;
  if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y) <= tol;
  const dist = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
  return dist <= tol;
}

export function pointHitsWire(p: WirePoint, wire: WireInstance, tol = 6): boolean {
  for (let i = 0; i < wire.points.length - 1; i++) {
    if (pointHitsSegment(p, wire.points[i], wire.points[i + 1], tol)) return true;
  }
  return false;
}

/**
 * Finds coordinates where 3+ wire branches or T-junctions meet so junction dots render accurately.
 */
export function computeJunctionDots(
  wires: WireInstance[],
  components: ComponentInstance[]
): WirePoint[] {
  const degree = new Map<string, { x: number; y: number; count: number }>();
  const bump = (x: number, y: number, inc = 1) => {
    const k = `${x},${y}`;
    const existing = degree.get(k);
    if (existing) existing.count += inc;
    else degree.set(k, { x, y, count: inc });
  };

  for (const w of wires) {
    if (w.points.length < 2) continue;
    bump(w.points[0].x, w.points[0].y, 1);
    bump(w.points[w.points.length - 1].x, w.points[w.points.length - 1].y, 1);
  }

  // Also count pins
  for (const c of components) {
    const def = PARTS_BY_TYPE[c.type];
    if (!def) continue;
    for (const pin of def.pins) {
      const pos = getPinWorldPos(c, pin);
      bump(pos.x, pos.y, 1);
    }
  }

  // Check T-junctions: endpoint of wire A lying strictly in the interior of a segment of wire B
  const tJunctions: WirePoint[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < wires.length; i++) {
    const wA = wires[i];
    if (wA.points.length < 2) continue;
    const ends = [wA.points[0], wA.points[wA.points.length - 1]];
    for (const end of ends) {
      for (let j = 0; j < wires.length; j++) {
        if (i === j) continue;
        const wB = wires[j];
        for (let s = 0; s < wB.points.length - 1; s++) {
          const p1 = wB.points[s];
          const p2 = wB.points[s + 1];
          const isEndpointOfB =
            (end.x === p1.x && end.y === p1.y) || (end.x === p2.x && end.y === p2.y);
          if (!isEndpointOfB && pointHitsSegment(end, p1, p2, 1)) {
            const k = `${end.x},${end.y}`;
            if (!seen.has(k)) {
              seen.add(k);
              tJunctions.push({ x: end.x, y: end.y });
            }
          }
        }
      }
    }
  }

  for (const entry of degree.values()) {
    if (entry.count >= 3) {
      const k = `${entry.x},${entry.y}`;
      if (!seen.has(k)) {
        seen.add(k);
        tJunctions.push({ x: entry.x, y: entry.y });
      }
    }
  }

  return tJunctions;
}

/**
 * Updates wire endpoints attached to moved/rotated components so wires stay attached cleanly.
 */
export function syncWiresToMovedComponents(
  wires: WireInstance[],
  components: ComponentInstance[],
  movedIds: Set<string>
): WireInstance[] {
  const compMap = new Map(components.map((c) => [c.id, c]));

  return wires.map((wire) => {
    const fromMoved = wire.from && movedIds.has(wire.from.componentId);
    const toMoved = wire.to && movedIds.has(wire.to.componentId);
    if (!fromMoved && !toMoved) return wire;

    const nextPts = wire.points.map((p) => ({ ...p }));
    if (fromMoved && wire.from) {
      const c = compMap.get(wire.from.componentId);
      const pin = c ? PARTS_BY_TYPE[c.type]?.pins.find((p) => p.id === wire.from!.pinId) : undefined;
      if (c && pin) {
        const wp = getPinWorldPos(c, pin);
        nextPts[0] = wp;
      }
    }
    if (toMoved && wire.to) {
      const c = compMap.get(wire.to.componentId);
      const pin = c ? PARTS_BY_TYPE[c.type]?.pins.find((p) => p.id === wire.to!.pinId) : undefined;
      if (c && pin) {
        const wp = getPinWorldPos(c, pin);
        nextPts[nextPts.length - 1] = wp;
      }
    }

    if (nextPts.length >= 2) {
      // Re-route cleanly if simple 2-3 point orthogonal wire
      if (nextPts.length <= 3) {
        return {
          ...wire,
          points: simplifyOrthogonalPoints(
            routeOrthogonal(nextPts[0], nextPts[nextPts.length - 1], true)
          ),
        };
      }
      // Otherwise adjust elbow adjacent to moved ends to preserve orthogonality
      if (fromMoved && nextPts.length >= 3) {
        nextPts[1] = { x: nextPts[1].x, y: nextPts[0].y };
      }
      if (toMoved && nextPts.length >= 3) {
        const last = nextPts.length - 1;
        nextPts[last - 1] = { x: nextPts[last - 1].x, y: nextPts[last].y };
      }
    }

    return { ...wire, points: simplifyOrthogonalPoints(nextPts) };
  });
}

export function validateProjectJson(rawText: string): {
  ok: true;
  schematic: CircuitSchematic;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (e) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${e instanceof Error ? e.message : 'Unable to parse file'}`,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Project file must contain a JSON object at top level.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
    return { ok: false, error: 'Missing or unsupported "schemaVersion" field in project file.' };
  }
  if (typeof obj.name !== 'string') {
    return { ok: false, error: 'Project file is missing a valid string "name" field.' };
  }
  if (!Array.isArray(obj.components)) {
    return { ok: false, error: 'Project file is missing a "components" array.' };
  }
  if (!Array.isArray(obj.wires)) {
    return { ok: false, error: 'Project file is missing a "wires" array.' };
  }

  const validTypes = new Set<string>(Object.keys(PARTS_BY_TYPE));
  const components: ComponentInstance[] = [];
  for (let i = 0; i < obj.components.length; i++) {
    const c = obj.components[i] as Record<string, unknown>;
    if (!c || typeof c !== 'object') {
      return { ok: false, error: `Component at index ${i} is not a valid object.` };
    }
    if (typeof c.id !== 'string' || typeof c.ref !== 'string') {
      return { ok: false, error: `Component at index ${i} is missing "id" or "ref".` };
    }
    if (typeof c.type !== 'string' || !validTypes.has(c.type)) {
      return {
        ok: false,
        error: `Component "${String(c.ref)}" has unknown or unsupported part type "${String(c.type)}".`,
      };
    }
    if (typeof c.x !== 'number' || !Number.isFinite(c.x) || typeof c.y !== 'number' || !Number.isFinite(c.y)) {
      return { ok: false, error: `Component "${c.ref}" has invalid coordinates.` };
    }
    const rot = c.rotation === 0 || c.rotation === 90 || c.rotation === 180 || c.rotation === 270 ? c.rotation : 0;
    const rawProps = c.props && typeof c.props === 'object' ? (c.props as Record<string, unknown>) : {};
    const mergedProps = { ...getDefaultProps(c.type as PartType) };
    for (const [k, v] of Object.entries(rawProps)) {
      if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') {
        mergedProps[k] = v;
      }
    }
    components.push({
      id: c.id,
      type: c.type as PartType,
      ref: c.ref,
      x: snapToGrid(c.x),
      y: snapToGrid(c.y),
      rotation: rot,
      flipX: Boolean(c.flipX),
      flipY: Boolean(c.flipY),
      props: mergedProps,
      failed: Boolean(c.failed),
      failureReason: typeof c.failureReason === 'string' ? c.failureReason : undefined,
    });
  }

  const wires: WireInstance[] = [];
  for (let i = 0; i < obj.wires.length; i++) {
    const w = obj.wires[i] as Record<string, unknown>;
    if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !Array.isArray(w.points)) {
      return { ok: false, error: `Wire at index ${i} is malformed.` };
    }
    if (w.points.length < 2) {
      return { ok: false, error: `Wire "${w.id}" has fewer than 2 points.` };
    }
    const pts: WirePoint[] = [];
    for (const pt of w.points) {
      const p = pt as Record<string, unknown>;
      if (!p || typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.y !== 'number' || !Number.isFinite(p.y)) {
        return { ok: false, error: `Wire "${w.id}" contains invalid point coordinates.` };
      }
      pts.push({ x: snapToGrid(p.x), y: snapToGrid(p.y) });
    }
    const parseEndpoint = (ep: unknown) => {
      if (!ep || typeof ep !== 'object') return undefined;
      const e = ep as Record<string, unknown>;
      if (typeof e.componentId === 'string' && typeof e.pinId === 'string') {
        return { componentId: e.componentId, pinId: e.pinId };
      }
      return undefined;
    };
    const rawProbe = w.probeChannel;
    const probeChannel =
      rawProbe === 1 || rawProbe === 2 || rawProbe === 3 || rawProbe === 4
        ? rawProbe
        : undefined;
    wires.push({
      id: w.id,
      points: pts,
      from: parseEndpoint(w.from),
      to: parseEndpoint(w.to),
      probeChannel,
    });
  }

  return {
    ok: true,
    schematic: {
      schemaVersion: obj.schemaVersion,
      name: obj.name,
      studentName: typeof obj.studentName === 'string' ? obj.studentName : '',
      components,
      wires,
    },
  };
}
