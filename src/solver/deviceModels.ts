import type {
  ComponentInstance,
  LogicFamily,
  LogicGateKind,
  OperatingState,
  PartTelemetry,
  TransistorRegion,
} from './types';

export const VT = 0.02585; // Thermal voltage kT/q at 300 K
export const GMIN_DEFAULT = 1e-12;
export const R_OPEN = 1e12;
export const R_SHORT_FAIL = 1.0;

/**
 * SPICE pnjlim: limits Newton-Raphson diode junction voltage step to prevent exp() overflow.
 */
export function pnjlim(vnew: number, vold: number, vt: number, vcrit: number): number {
  if (vnew > vcrit && Math.abs(vnew - vold) > 2 * vt) {
    if (vold > 0) {
      const arg = 1 + (vnew - vold) / vt;
      if (arg > 0) {
        vnew = vold + vt * Math.log(arg);
      } else {
        vnew = vcrit;
      }
    } else {
      vnew = vt * Math.log(vnew / vt);
    }
  }
  return Math.max(-60, Math.min(10, vnew));
}

/**
 * SPICE fetlim-style step limiter for MOSFET gate-source voltage.
 */
export function fetlim(vnew: number, vold: number, vto: number): number {
  const vtsthi = Math.abs(vold - vto) + 2.0;
  const vtstlo = 0.5 * Math.abs(vold - vto) + 1.0;
  const vtox = vto + 3.5;
  const dv = vnew - vold;

  if (vold >= vto) {
    if (dv >= 0) {
      if (vnew > vtox && dv > vtsthi) {
        return vold + vtsthi;
      }
    } else {
      const vtemp = Math.max(vto - 0.5, vold - vtstlo);
      if (vnew < vtemp) return vtemp;
    }
  } else {
    if (dv >= 0) {
      const vtemp = vold + vtstlo;
      if (vnew > vto + 0.5) {
        return Math.min(vnew, vto + 0.5, vtemp);
      }
    } else {
      const vtemp = vold - vtstlo;
      if (vnew < vtemp) return vtemp;
    }
  }
  return Math.max(-60, Math.min(60, vnew));
}

export interface MnaStampFns {
  addA: (rowNodeOrIdx: number, colNodeOrIdx: number, val: number, isNodeRow?: boolean, isNodeCol?: boolean) => void;
  addRhsNode: (node: number, val: number) => void;
  stampG: (n1: number, n2: number, g: number) => void;
  stampI: (nFrom: number, nTo: number, iVal: number) => void;
}

export interface DiodeEvalParams {
  is: number;
  n: number;
  rs: number;
  vfInit: number;
  zenerVoltage?: number;
}

export function getDiodeModelParams(comp: ComponentInstance): DiodeEvalParams {
  if (comp.type === 'signal_diode') {
    return { is: 2.5e-9, n: 1.75, rs: 0.6, vfInit: 0.62 };
  }
  if (comp.type === 'rectifier_diode') {
    return { is: 7.0e-9, n: 1.85, rs: 0.08, vfInit: 0.66 };
  }
  // Zener diode
  const vz = Math.max(1.5, Number(comp.props.zenerVoltage ?? 5.1));
  return { is: 2.0e-9, n: 1.6, rs: 0.4, vfInit: 0.65, zenerVoltage: vz };
}

export function evalDiodeCurrent(vdFwd: number, params: DiodeEvalParams): {
  id: number;
  gd: number;
  idRev: number;
  gdRev: number;
} {
  const nVt = params.n * VT;
  const expArg = Math.min(60, Math.max(-40, vdFwd / nVt));
  const expVal = Math.exp(expArg);
  const id = params.is * (expVal - 1);
  const gd = (params.is / nVt) * expVal;

  let idRev = 0;
  let gdRev = 0;
  if (params.zenerVoltage !== undefined) {
    const isRev = 1e-8;
    const nRevVt = 1.15 * VT;
    // Shift so reverse breakdown reaches 5 mA right at V_KA = zenerVoltage
    const vShift = params.zenerVoltage - nRevVt * Math.log(0.005 / isRev + 1);
    const vdRev = -vdFwd - vShift;
    const expRevArg = Math.min(60, Math.max(-40, vdRev / nRevVt));
    const expRev = Math.exp(expRevArg);
    idRev = isRev * (expRev - 1); // Current flowing K -> A (so subtract from A -> K)
    gdRev = (isRev / nRevVt) * expRev;
  }

  return { id, gd, idRev, gdRev };
}

export interface BjtEval {
  ib: number;
  ic: number;
  ie: number;
  dib_dvbe: number;
  dib_dvbc: number;
  dic_dvbe: number;
  dic_dvbc: number;
  vbe: number;
  vbc: number;
  vce: number;
  region: TransistorRegion;
}

export function evalBjt(
  vbe: number,
  vbc: number,
  beta: number,
  gmin: number
): BjtEval {
  const is = 1e-13;
  const nfVt = 1.04 * VT;
  const nrVt = 1.0 * VT;
  const br = 2.0;
  const vaf = 100.0;
  const vce = vbe - vbc;

  const expF = Math.exp(Math.min(60, Math.max(-40, vbe / nfVt)));
  const expR = Math.exp(Math.min(60, Math.max(-40, vbc / nrVt)));
  const iF = is * (expF - 1);
  const gF = (is / nfVt) * expF;
  const iR = is * (expR - 1);
  const gR = (is / nrVt) * expR;

  const early = vce > 0 ? 1 + vce / vaf : 1.0;
  const dEarly_dvce = vce > 0 ? 1 / vaf : 0;

  const ib = iF / beta + iR / br + gmin * (vbe + vbc);
  const ic = iF * early - iR * (1 + 1 / br) + gmin * vce;
  const ie = ib + ic;

  const dib_dvbe = gF / beta + gmin;
  const dib_dvbc = gR / br + gmin;
  const dic_dvbe = gF * early + iF * dEarly_dvce + gmin;
  const dic_dvbc = -gR * (1 + 1 / br) - iF * dEarly_dvce - gmin;

  let region: TransistorRegion = 'CUTOFF';
  if (vbe >= 0.45 || Math.abs(ic) >= 2e-5) {
    if (vbc > 0.1 || vce < 0.35 || (ib > 1e-6 && Math.abs(ic) < 0.85 * beta * ib)) {
      region = 'SATURATION';
    } else {
      region = 'ACTIVE';
    }
  }

  return {
    ib,
    ic,
    ie,
    dib_dvbe,
    dib_dvbc,
    dic_dvbe,
    dic_dvbc,
    vbe,
    vbc,
    vce,
    region,
  };
}

export interface MosfetEval {
  idTotal: number; // Net current D -> S (in polarity coordinates)
  gm: number;
  gds: number;
  region: TransistorRegion;
  vgs: number;
  vds: number;
}

export function evalMosfet(
  vgs: number,
  vds: number,
  vth: number,
  kp: number,
  gmin: number
): MosfetEval {
  const lambda = 0.02;
  let idCh = 0;
  let gm = 0;
  let gds = gmin;

  if (vds >= 0) {
    if (vgs > vth) {
      const vov = vgs - vth;
      const early = 1 + lambda * vds;
      if (vds < vov) {
        idCh = kp * (vov * vds - 0.5 * vds * vds) * early;
        gm = kp * vds * early;
        gds = kp * (vov - vds) * early + kp * (vov * vds - 0.5 * vds * vds) * lambda + gmin;
      } else {
        idCh = 0.5 * kp * vov * vov * early;
        gm = kp * vov * early;
        gds = 0.5 * kp * vov * vov * lambda + gmin;
      }
    }
  } else {
    // Reverse conduction (drain/source swapped) via symmetric channel + body diode S->D
    const vgd = vgs - vds;
    const vsd = -vds;
    if (vgd > vth) {
      const vov = vgd - vth;
      const early = 1 + lambda * vsd;
      if (vsd < vov) {
        idCh = -kp * (vov * vsd - 0.5 * vsd * vsd) * early;
        gm = -kp * vsd * early;
        gds = kp * vov * early - kp * (vov * vsd - 0.5 * vsd * vsd) * lambda + gmin;
      } else {
        idCh = -0.5 * kp * vov * vov * early;
        gm = -kp * vov * early;
        gds = kp * vov * early - 0.5 * kp * vov * vov * lambda + gmin;
      }
    }
  }

  // Integral body diode (S -> D)
  const isBody = 1e-9;
  const nBodyVt = 1.5 * VT;
  const vBody = Math.min(1.5, -vds);
  const expBody = Math.exp(Math.min(55, Math.max(-40, vBody / nBodyVt)));
  const iBody = isBody * (expBody - 1);
  const gBody = (isBody / nBodyVt) * expBody;

  const idTotal = idCh - iBody + gmin * vds;
  const gdsTotal = Math.max(gmin, gds + gBody);

  let region: TransistorRegion = 'CUTOFF';
  if (vgs >= vth) {
    region = Math.abs(vds) < vgs - vth ? 'ACTIVE' : 'SATURATION';
  }

  return { idTotal, gm, gds: gdsTotal, region, vgs, vds };
}

export function evalLogicGate(
  gateType: LogicGateKind,
  family: LogicFamily,
  va: number,
  vb: number
): {
  vdd: number;
  vTarget: number;
  dvTarget_dVa: number;
  dvTarget_dVb: number;
  logicLevel: 'HIGH' | 'LOW' | 'INDETERMINATE';
  inputIndeterminate: boolean;
} {
  const vdd = family === 'cmos_3v3' ? 3.3 : 5.0;
  const vMid = 0.5 * vdd;
  const slopeV = 0.06 * vdd;

  const uA = (va - vMid) / slopeV;
  const uB = (vb - vMid) / slopeV;
  const thA = Math.tanh(uA);
  const thB = Math.tanh(uB);
  const pA = 0.5 * (1 + thA);
  const pB = 0.5 * (1 + thB);
  const dpA = (0.5 / slopeV) * (1 - thA * thA);
  const dpB = (0.5 / slopeV) * (1 - thB * thB);

  let pOut = 0;
  let dpOut_dpA = 0;
  let dpOut_dpB = 0;

  switch (gateType) {
    case 'AND':
      pOut = pA * pB;
      dpOut_dpA = pB;
      dpOut_dpB = pA;
      break;
    case 'NAND':
      pOut = 1 - pA * pB;
      dpOut_dpA = -pB;
      dpOut_dpB = -pA;
      break;
    case 'OR':
      pOut = 1 - (1 - pA) * (1 - pB);
      dpOut_dpA = 1 - pB;
      dpOut_dpB = 1 - pA;
      break;
    case 'NOR':
      pOut = (1 - pA) * (1 - pB);
      dpOut_dpA = -(1 - pB);
      dpOut_dpB = -(1 - pA);
      break;
    case 'XOR':
      pOut = pA * (1 - pB) + (1 - pA) * pB;
      dpOut_dpA = 1 - 2 * pB;
      dpOut_dpB = 1 - 2 * pA;
      break;
    case 'NOT':
    default:
      pOut = 1 - pA;
      dpOut_dpA = -1;
      dpOut_dpB = 0;
      break;
  }

  const vTarget = pOut * vdd;
  const dvTarget_dVa = dpOut_dpA * dpA * vdd;
  const dvTarget_dVb = dpOut_dpB * dpB * vdd;

  const vLowThresh = 0.3 * vdd;
  const vHighThresh = 0.7 * vdd;
  const logicLevel =
    vTarget >= vHighThresh ? 'HIGH' : vTarget <= vLowThresh ? 'LOW' : 'INDETERMINATE';
  const inputIndeterminate =
    (va > vLowThresh && va < vHighThresh) ||
    (gateType !== 'NOT' && vb > vLowThresh && vb < vHighThresh);

  return {
    vdd,
    vTarget,
    dvTarget_dVa,
    dvTarget_dVb,
    logicLevel,
    inputIndeterminate,
  };
}

export interface MotorMechanics {
  ke: number;
  ra: number;
  la: number;
  j: number; // rotor inertia kg*m^2
  b: number; // viscous damping N*m/(rad/s)
  tCoulomb: number; // static/coulomb friction N*m
  tLoad: number; // external shaft load N*m
}

export function getMotorParams(comp: ComponentInstance): MotorMechanics {
  const ra = Math.max(0.1, Number(comp.props.armatureResistance ?? 4));
  const la = Math.max(1e-5, Number(comp.props.armatureInductance ?? 2e-3));
  const ke = Math.max(0.001, Number(comp.props.ke ?? 0.015));
  const tLoadNm = Math.max(0, Number(comp.props.loadTorque ?? 0)) * 1e-3;
  return {
    ke,
    ra,
    la,
    j: 2.0e-5,
    b: 1.5e-5,
    tCoulomb: 0.0008,
    tLoad: tLoadNm,
  };
}

export function computeSteadyStateMotor(
  vApplied: number,
  params: MotorMechanics
): { omega: number; current: number; backEmf: number; stalled: boolean } {
  const { ke, ra, b, tCoulomb, tLoad } = params;
  const kt = ke;
  const totalFriction = tCoulomb + tLoad;
  const iStall = vApplied / ra;
  const tStall = Math.abs(kt * iStall);

  if (Math.abs(vApplied) < 1e-4 || tStall <= totalFriction) {
    return {
      omega: 0,
      current: iStall,
      backEmf: 0,
      stalled: Math.abs(vApplied) > 0.05,
    };
  }

  const sign = vApplied >= 0 ? 1 : -1;
  const omega = (vApplied * kt - sign * ra * totalFriction) / (ke * kt + ra * b);
  const backEmf = ke * omega;
  const current = (vApplied - backEmf) / ra;
  return { omega, current, backEmf, stalled: false };
}

export function finalizeMotorTelemetry(
  comp: ComponentInstance,
  vAcross: number,
  iThrough: number,
  omega: number,
  angleDeg: number,
  stalled: boolean,
  maxVoltageRating: number
): {
  power: number;
  currentPct: number;
  voltagePct: number;
  powerPct: number;
  opState: OperatingState;
  detail: string;
  motorRpm: number;
  motorAngleDeg: number;
  motorStalled: boolean;
} {
  const iMax = Math.max(0.05, Number(comp.props.maxCurrent ?? 1.5));
  const vMax = Math.max(1, maxVoltageRating);
  const power = Math.abs(vAcross * iThrough);
  const currentPct = (Math.abs(iThrough) / iMax) * 100;
  const voltagePct = (Math.abs(vAcross) / vMax) * 100;
  const powerPct = (power / 10) * 100;
  const rpm = (omega * 60) / (2 * Math.PI);

  let opState: OperatingState = comp.failed ? 'FAILED' : 'OK';
  let detail = comp.failed ? comp.failureReason ?? 'Burnt open' : '';

  if (!comp.failed) {
    if (currentPct > 100 || voltagePct > 100 || powerPct > 100) {
      opState = 'OVERLOADED';
      detail =
        currentPct > 100
          ? `Stall/overcurrent ${Math.abs(iThrough).toFixed(2)} A > ${iMax} A rating`
          : `Voltage ${Math.abs(vAcross).toFixed(1)} V > ${vMax} V rating`;
    } else if (stalled && Math.abs(vAcross) > 0.05) {
      opState = 'UNDERDRIVEN';
      detail = `STALLED (0 RPM, I=${(Math.abs(iThrough) * 1000).toFixed(0)} mA < breakaway)`;
    } else if (Math.abs(vAcross) <= 0.05 && Math.abs(rpm) < 1) {
      opState = 'OK';
      detail = 'Idle (0 RPM)';
    } else {
      opState = 'OK';
      detail = `${Math.round(rpm)} RPM (Eb=${(getMotorParams(comp).ke * omega).toFixed(2)} V)`;
    }
  }

  return {
    power,
    currentPct,
    voltagePct,
    powerPct,
    opState,
    detail,
    motorRpm: rpm,
    motorAngleDeg: angleDeg,
    motorStalled: stalled,
  };
}

export function buildTransistorDetail(
  type: 'npn_bjt' | 'pnp_bjt' | 'n_mosfet' | 'p_mosfet',
  tel: Pick<PartTelemetry, 'voltageAcross' | 'currentThrough'>,
  region: TransistorRegion
): string {
  if (type === 'npn_bjt' || type === 'pnp_bjt') {
    const icMa = (Math.abs(tel.currentThrough) * 1000).toFixed(2);
    return `${region} · Ic=${icMa} mA, Vce=${tel.voltageAcross.toFixed(2)} V`;
  }
  const idStr = Math.abs(tel.currentThrough) >= 1
    ? `${Math.abs(tel.currentThrough).toFixed(2)} A`
    : `${(Math.abs(tel.currentThrough) * 1000).toFixed(2)} mA`;
  if (region === 'ACTIVE') return `ACTIVE (Ohmic) · Id=${idStr}`;
  if (region === 'SATURATION') return `SATURATION (Pinch-off) · Id=${idStr}`;
  return `CUTOFF · Vds=${tel.voltageAcross.toFixed(2)} V`;
}
