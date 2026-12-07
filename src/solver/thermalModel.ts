import { PARTS_BY_TYPE } from './partsCatalog';
import type {
  ComponentInstance,
  FailureModeSetting,
  SimEvent,
  SolverResult,
  ThermalPartState,
} from './types';
import { formatSI } from './units';

export interface ThermalStepOutput {
  updatedStates: Record<string, ThermalPartState>;
  newlyFailedIds: string[];
  newEvents: SimEvent[];
}

let eventSeq = 1;

function nextEventId(): string {
  return `evt_${Date.now()}_${eventSeq++}`;
}

/**
 * Advances thermal/energy accumulators for a time step dtSeconds.
 * Brief spikes warn; sustained overloads fail permanently (when failureMode === 'realistic').
 */
export function stepThermalModel(
  components: ComponentInstance[],
  solverResult: SolverResult,
  prevStates: Record<string, ThermalPartState>,
  simTimeMs: number,
  dtSeconds: number,
  failureMode: FailureModeSetting
): ThermalStepOutput {
  const updatedStates: Record<string, ThermalPartState> = {};
  const newlyFailedIds: string[] = [];
  const newEvents: SimEvent[] = [];

  if (!solverResult.ok || failureMode === 'off') {
    for (const c of components) {
      const prev = prevStates[c.id];
      updatedStates[c.id] = prev
        ? { ...prev, failed: !!c.failed }
        : { energy: 0, i2tAccum: 0, failed: !!c.failed };
    }
    return { updatedStates, newlyFailedIds, newEvents };
  }

  const COOL_TAU = 0.6; // seconds for thermal cool-down when load drops

  for (const comp of components) {
    const def = PARTS_BY_TYPE[comp.type];
    const tel = solverResult.telemetry[comp.id];
    const prev: ThermalPartState = prevStates[comp.id] ?? {
      energy: 0,
      i2tAccum: 0,
      failed: !!comp.failed,
      failureReason: comp.failureReason,
    };

    if (comp.failed || prev.failed) {
      updatedStates[comp.id] = { ...prev, failed: true };
      continue;
    }

    if (!tel || def.ratings.failureBehavior === 'none') {
      updatedStates[comp.id] = { ...prev, failed: false };
      continue;
    }

    let energy = prev.energy;
    let i2tAccum = prev.i2tAccum;
    let overloadReason = '';
    let isOverloaded = false;

    if (comp.type === 'fuse') {
      const iRating = Math.max(1e-3, Number(comp.props.currentRating ?? 0.5));
      const i2tRating = Math.max(1e-5, Number(comp.props.i2tRating ?? 0.05));
      const iMag = Math.abs(tel.currentThrough);

      if (iMag > iRating) {
        isOverloaded = true;
        i2tAccum += (iMag * iMag - iRating * iRating) * dtSeconds;
        energy = Math.min(1.5, i2tAccum / i2tRating);
        overloadReason = `current ${formatSI(iMag, 'A')} exceeded ${formatSI(iRating, 'A')} rating (I²t ${i2tAccum.toFixed(4)} > ${i2tRating.toFixed(4)} A²s)`;
      } else {
        const coolFactor = Math.exp(-dtSeconds / COOL_TAU);
        i2tAccum *= coolFactor;
        energy *= coolFactor;
      }
    } else {
      // Determine maximum stress ratio across current, voltage, power
      const cRatio = tel.currentPct / 100;
      const vRatio = tel.voltagePct / 100;
      const pRatio = tel.powerPct / 100;
      const maxRatio = Math.max(cRatio, vRatio, pRatio);

      if (maxRatio > 1.0) {
        isOverloaded = true;
        // Severe overloads (e.g. LED directly across 5V -> ratio ~18x, 10ohm across 5V -> ratio 10x)
        // must accumulate fast enough to fail in < 50 ms!
        // Gentle overloads (e.g. 1.2x) take ~1.5s so brief spikes only warn.
        const excess = maxRatio - 1.0;
        const ratePerSec = 0.8 * Math.pow(excess, 1.35) + 0.4 * excess;
        energy = Math.min(2.0, energy + ratePerSec * dtSeconds);

        if (cRatio >= vRatio && cRatio >= pRatio) {
          const iMax = Number(comp.props.maxCurrent ?? def.ratings.maxCurrent ?? 0);
          overloadReason = `current ${formatSI(Math.abs(tel.currentThrough), 'A')} exceeded rating ${formatSI(iMax, 'A')}`;
        } else if (pRatio >= vRatio) {
          const pMax = Number(comp.props.powerRating ?? comp.props.maxPower ?? def.ratings.maxPower ?? 0);
          overloadReason = `power ${formatSI(tel.powerDissipated, 'W')} exceeded rating ${formatSI(pMax, 'W')}`;
        } else {
          if (
            comp.type === 'capacitor' &&
            comp.props.kind === 'electrolytic' &&
            tel.voltageAcross < -1.5
          ) {
            overloadReason = `reverse polarity ${tel.voltageAcross.toFixed(2)} V exceeded -1.5 V electrolytic limit`;
          } else if (
            (comp.type === 'rv32i_mcu' || comp.type === 'mcs51_mcu') &&
            tel.voltageAcross < -0.3
          ) {
            overloadReason = `reverse supply ${tel.voltageAcross.toFixed(2)} V damaged VCC/GND rails`;
          } else {
            const vMax = Number(
              comp.props.maxReverseVoltage ?? comp.props.maxVoltage ?? def.ratings.maxVoltage ?? 0
            );
            overloadReason = `voltage ${formatSI(Math.abs(tel.voltageAcross), 'V')} exceeded rating ${formatSI(vMax, 'V')}`;
          }
        }
      } else {
        energy *= Math.exp(-dtSeconds / COOL_TAU);
      }
    }

    let lastWarned = prev.lastWarnedOverload ?? false;
    if (isOverloaded && !lastWarned && energy < 1.0) {
      lastWarned = true;
      newEvents.push({
        id: nextEventId(),
        simTimeMs,
        severity: 'warning',
        componentId: comp.id,
        componentRef: comp.ref,
        message: `${comp.ref} OVERLOADED: ${overloadReason}`,
      });
    } else if (!isOverloaded) {
      lastWarned = false;
    }

    if (energy >= 1.0 && failureMode === 'realistic') {
      const reason = `FAILED: ${overloadReason}`;
      newlyFailedIds.push(comp.id);
      newEvents.push({
        id: nextEventId(),
        simTimeMs,
        severity: 'error',
        componentId: comp.id,
        componentRef: comp.ref,
        message: `${comp.ref} ${reason}`,
      });
      updatedStates[comp.id] = {
        energy: 1.0,
        i2tAccum,
        failed: true,
        failedAtSimMs: simTimeMs,
        failureReason: overloadReason,
        lastWarnedOverload: true,
      };
    } else {
      updatedStates[comp.id] = {
        energy,
        i2tAccum,
        failed: false,
        lastWarnedOverload: lastWarned,
      };
    }
  }

  return { updatedStates, newlyFailedIds, newEvents };
}
