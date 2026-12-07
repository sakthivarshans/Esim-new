export interface SignalMeasurements {
  min: number;
  max: number;
  peakToPeak: number;
  average: number;
  rms: number;
  frequencyHz: number | null;
  dutyCyclePct: number | null;
  riseTimeSec: number | null;
  sampleCount: number;
}

export interface FftResult {
  freqsHz: Float64Array;
  magnitudesV: Float64Array;
  peakFreqHz: number;
  peakMagV: number;
}

/**
 * Computes time-weighted measurements over samples in [tStartSec, tEndSec].
 */
export function computeMeasurements(
  times: number[],
  values: number[],
  tStartSec: number,
  tEndSec: number
): SignalMeasurements | null {
  const segT: number[] = [];
  const segV: number[] = [];
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const v = values[i];
    if (t >= tStartSec && t <= tEndSec && Number.isFinite(v)) {
      segT.push(t);
      segV.push(v);
    }
  }
  if (segT.length < 2) return null;

  let min = Infinity;
  let max = -Infinity;
  for (const v of segV) {
    if (v < min) min = v;
    if (v > max) max = v;
  }

  let area = 0;
  let areaSq = 0;
  let totalDur = 0;
  for (let i = 0; i < segT.length - 1; i++) {
    const dt = segT[i + 1] - segT[i];
    if (dt <= 0) continue;
    const v1 = segV[i];
    const v2 = segV[i + 1];
    area += 0.5 * (v1 + v2) * dt;
    areaSq += ((v1 * v1 + v1 * v2 + v2 * v2) / 3) * dt;
    totalDur += dt;
  }

  const average = totalDur > 0 ? area / totalDur : segV[0];
  const rms = totalDur > 0 ? Math.sqrt(Math.max(0, areaSq / totalDur)) : Math.abs(segV[0]);
  const peakToPeak = max - min;

  let frequencyHz: number | null = null;
  let dutyCyclePct: number | null = null;
  let riseTimeSec: number | null = null;

  if (peakToPeak > 1e-4) {
    const mid = min + 0.5 * peakToPeak;
    const risingTimes: number[] = [];
    let highTime = 0;

    for (let i = 0; i < segT.length - 1; i++) {
      const dt = segT[i + 1] - segT[i];
      if (dt <= 0) continue;
      const v1 = segV[i];
      const v2 = segV[i + 1];
      if (v1 >= mid && v2 >= mid) {
        highTime += dt;
      } else if (v1 >= mid || v2 >= mid) {
        highTime += 0.5 * dt;
      }
      if (v1 < mid && v2 >= mid) {
        const frac = (mid - v1) / (v2 - v1);
        risingTimes.push(segT[i] + frac * dt);
      }
    }

    if (risingTimes.length >= 2) {
      let sumPeriod = 0;
      for (let i = 1; i < risingTimes.length; i++) {
        sumPeriod += risingTimes[i] - risingTimes[i - 1];
      }
      const avgPeriod = sumPeriod / (risingTimes.length - 1);
      if (avgPeriod > 0) frequencyHz = 1 / avgPeriod;
    }

    if (totalDur > 0) {
      dutyCyclePct = (highTime / totalDur) * 100;
    }

    // Rise time 10% -> 90% on first rising edge
    const v10 = min + 0.1 * peakToPeak;
    const v90 = min + 0.9 * peakToPeak;
    let t10: number | null = null;
    for (let i = 0; i < segT.length - 1; i++) {
      const v1 = segV[i];
      const v2 = segV[i + 1];
      const dt = segT[i + 1] - segT[i];
      if (dt <= 0) continue;
      if (t10 === null && v1 <= v10 && v2 > v10) {
        t10 = segT[i] + ((v10 - v1) / (v2 - v1)) * dt;
      } else if (t10 !== null && v1 <= v90 && v2 >= v90) {
        const t90 = segT[i] + ((v90 - v1) / (v2 - v1)) * dt;
        if (t90 >= t10) {
          riseTimeSec = t90 - t10;
          break;
        }
      }
    }
  }

  return {
    min,
    max,
    peakToPeak,
    average,
    rms,
    frequencyHz,
    dutyCyclePct,
    riseTimeSec,
    sampleCount: segT.length,
  };
}

/**
 * Resamples [tStartSec, tEndSec] uniformly and computes Radix-2 Cooley-Tukey FFT with Hann window.
 */
export function computeFFT(
  times: number[],
  values: number[],
  tStartSec: number,
  tEndSec: number,
  fftSize = 512
): FftResult | null {
  const span = tEndSec - tStartSec;
  if (span <= 0 || times.length < 4) return null;

  // Resample via linear interpolation
  const real = new Float64Array(fftSize);
  const imag = new Float64Array(fftSize);

  let ptr = 0;
  let validCount = 0;
  let mean = 0;

  for (let i = 0; i < fftSize; i++) {
    const t = tStartSec + (i / (fftSize - 1)) * span;
    while (ptr < times.length - 2 && times[ptr + 1] < t) ptr++;
    const t1 = times[ptr];
    const t2 = times[Math.min(times.length - 1, ptr + 1)];
    const v1 = values[ptr];
    const v2 = values[Math.min(values.length - 1, ptr + 1)];
    let v = v1;
    if (t2 > t1 && Number.isFinite(v1) && Number.isFinite(v2)) {
      const alpha = Math.max(0, Math.min(1, (t - t1) / (t2 - t1)));
      v = v1 + alpha * (v2 - v1);
    }
    if (!Number.isFinite(v)) v = 0;
    else validCount++;
    real[i] = v;
    mean += v;
  }

  if (validCount < 8) return null;
  mean /= fftSize;

  // Remove DC offset and apply Hann window
  for (let i = 0; i < fftSize; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
    real[i] = (real[i] - mean) * w;
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < fftSize; i++) {
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
    let m = fftSize >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  // Butterfly stages
  for (let len = 2; len <= fftSize; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wCos = Math.cos(angle);
    const wSin = Math.sin(angle);
    for (let start = 0; start < fftSize; start += len) {
      let curCos = 1;
      let curSin = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = start + k;
        const oddIdx = evenIdx + half;
        const tr = curCos * real[oddIdx] - curSin * imag[oddIdx];
        const ti = curCos * imag[oddIdx] + curSin * real[oddIdx];
        real[oddIdx] = real[evenIdx] - tr;
        imag[oddIdx] = imag[evenIdx] - ti;
        real[evenIdx] += tr;
        imag[evenIdx] += ti;

        const nextCos = curCos * wCos - curSin * wSin;
        curSin = curCos * wSin + curSin * wCos;
        curCos = nextCos;
      }
    }
  }

  const bins = fftSize >> 1;
  const fs = (fftSize - 1) / span;
  const freqsHz = new Float64Array(bins);
  const magnitudesV = new Float64Array(bins);
  // Coherent gain of Hann window is 0.5, single-sided spectrum multiplies by 2/N -> 4/N
  const scale = 4 / fftSize;

  let peakFreqHz = 0;
  let peakMagV = 0;

  for (let k = 0; k < bins; k++) {
    freqsHz[k] = (k * fs) / fftSize;
    const mag = Math.hypot(real[k], imag[k]) * scale;
    magnitudesV[k] = mag;
    if (k > 0 && mag > peakMagV) {
      peakMagV = mag;
      peakFreqHz = freqsHz[k];
    }
  }

  return { freqsHz, magnitudesV, peakFreqHz, peakMagV };
}
