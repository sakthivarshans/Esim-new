import React from 'react';
import { LED_MODELS, SCOPE_CHANNEL_COLORS } from '../solver/partsCatalog';
import type {
  LedColor,
  PartTelemetry,
  PartType,
  ScopeChannelId,
  SymbolStandard,
} from '../solver/types';
import { formatSI, formatSIMeter } from '../solver/units';

interface PartSymbolProps {
  type: PartType;
  props: Record<string, number | boolean | string>;
  standard: SymbolStandard;
  failed?: boolean;
  justFailed?: boolean;
  selected?: boolean;
  telemetry?: PartTelemetry;
  showLight?: boolean;
  /** Render compactly inside palette thumbnail */
  isPalette?: boolean;
}

const STROKE_BASE = '#1B1530';
const STROKE_FAIL = '#E5484D';
const CHAR_FILL = '#2D2538';

export const PartSymbol: React.FC<PartSymbolProps> = ({
  type,
  props,
  standard,
  failed = false,
  justFailed = false,
  selected = false,
  telemetry,
  showLight = true,
  isPalette = false,
}) => {
  const stroke = failed ? STROKE_FAIL : selected ? '#6C3BE8' : STROKE_BASE;
  const sw = 1.5;

  const renderCharOverlay = () => {
    if (!failed) return null;
    return (
      <g>
        {/* Charred scorching mark */}
        <circle
          cx={0}
          cy={0}
          r={13}
          fill={CHAR_FILL}
          fillOpacity={0.22}
          stroke={STROKE_FAIL}
          strokeWidth={1.2}
          strokeDasharray="3 2"
        />
        <path
          d="M -6 -6 L 6 6 M 6 -6 L -6 6"
          stroke={STROKE_FAIL}
          strokeWidth={1.5}
          strokeLinecap="round"
        />
        {justFailed && !isPalette && (
          <g className="animate-smoke" data-no-export="true">
            <circle cx={-3} cy={-12} r={5} fill="#6E6A85" fillOpacity={0.45} />
            <circle cx={5} cy={-16} r={6} fill="#6E6A85" fillOpacity={0.35} />
            <circle cx={0} cy={-21} r={7} fill="#9C96B0" fillOpacity={0.25} />
          </g>
        )}
      </g>
    );
  };

  switch (type) {
    case 'ground':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={0} y1={-20} x2={0} y2={0} />
          <line x1={-14} y1={0} x2={14} y2={0} />
          <line x1={-9} y1={6} x2={9} y2={6} />
          <line x1={-4} y1={12} x2={4} y2={12} />
        </g>
      );

    case 'battery':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={0} y1={-30} x2={0} y2={-6} />
          <line x1={-15} y1={-6} x2={15} y2={-6} />
          <line x1={-8} y1={0} x2={8} y2={0} strokeWidth={2.2} />
          <line x1={-15} y1={6} x2={15} y2={6} />
          <line x1={-8} y1={12} x2={8} y2={12} strokeWidth={2.2} />
          <line x1={0} y1={12} x2={0} y2={30} />
          {/* Polarity markers */}
          <path d="M 10 -16 L 16 -16 M 13 -19 L 13 -13" strokeWidth={1.2} />
          <path d="M 10 20 L 16 20" strokeWidth={1.2} />
          {renderCharOverlay()}
        </g>
      );

    case 'bench_supply': {
      const enabled = props.enabled !== false;
      const isCc = telemetry?.ccModeActive ?? false;
      return (
        <g>
          <rect
            x={-30}
            y={-22}
            width={58}
            height={44}
            rx={6}
            fill={failed ? '#FCEBEB' : '#FFFFFF'}
            stroke={stroke}
            strokeWidth={sw}
          />
          {/* Terminal leads to pins at (40, -10) and (40, 10) */}
          <line x1={28} y1={-10} x2={40} y2={-10} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={28} y1={10} x2={40} y2={10} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          {/* Plus / minus marks */}
          <circle cx={28} cy={-10} r={2.5} fill="#E5484D" stroke="none" />
          <circle cx={28} cy={10} r={2.5} fill="#1B1530" stroke="none" />
          {/* Mini front-panel readout */}
          <rect x={-24} y={-15} width={44} height={18} rx={3} fill="#1B1530" />
          <text
            x={-2}
            y={-3}
            textAnchor="middle"
            fontSize={8.5}
            className="font-mono-num"
            fill={enabled ? (isCc ? '#E8A317' : '#FFFFFF') : '#6E6A85'}
          >
            {enabled ? `${Number(props.voltage ?? 5).toFixed(1)}V` : 'OFF'}
          </text>
          <text
            x={-2}
            y={14}
            textAnchor="middle"
            fontSize={7.5}
            fontWeight={600}
            fill={isCc ? '#E8A317' : enabled ? '#1FA971' : '#6E6A85'}
          >
            {enabled ? (isCc ? 'CC' : 'CV') : 'STBY'}
          </text>
          {renderCharOverlay()}
        </g>
      );
    }

    case 'resistor':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-40} y1={0} x2={-20} y2={0} />
          <line x1={20} y1={0} x2={40} y2={0} />
          {standard === 'ansi' ? (
            <path
              d="M -20 0 L -16 -7 L -9 7 L -3 -7 L 3 7 L 9 -7 L 16 7 L 20 0"
              fill={failed ? '#FCEBEB' : 'none'}
            />
          ) : (
            <rect
              x={-20}
              y={-7}
              width={40}
              height={14}
              fill={failed ? '#FCEBEB' : '#FFFFFF'}
            />
          )}
          {renderCharOverlay()}
        </g>
      );

    case 'potentiometer': {
      const alpha = Math.max(0, Math.min(100, Number(props.wiper ?? 50))) / 100;
      const wiperX = -16 + alpha * 32;
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-40} y1={0} x2={-20} y2={0} />
          <line x1={20} y1={0} x2={40} y2={0} />
          {standard === 'ansi' ? (
            <path d="M -20 0 L -16 -7 L -9 7 L -3 -7 L 3 7 L 9 -7 L 16 7 L 20 0" />
          ) : (
            <rect x={-20} y={-7} width={40} height={14} fill={failed ? '#FCEBEB' : '#FFFFFF'} />
          )}
          {/* Wiper lead from (0, -30) to moving contact arrow */}
          <polyline points={`0,-30 0,-18 ${wiperX.toFixed(1)},-18 ${wiperX.toFixed(1)},-9`} />
          <path d={`M ${(wiperX - 3).toFixed(1)} -13 L ${wiperX.toFixed(1)} -8 L ${(wiperX + 3).toFixed(1)} -13`} />
          {renderCharOverlay()}
        </g>
      );
    }

    case 'spst_switch': {
      const closed = props.closed === true && !failed;
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-30} y1={0} x2={-13} y2={0} />
          <line x1={13} y1={0} x2={30} y2={0} />
          <circle cx={-13} cy={0} r={2.5} fill="#FFFFFF" />
          <circle cx={13} cy={0} r={2.5} fill="#FFFFFF" />
          <line
            x1={-11}
            y1={-1}
            x2={13}
            y2={closed ? 0 : -13}
            stroke={closed ? '#1FA971' : stroke}
            strokeWidth={1.8}
          />
          {renderCharOverlay()}
        </g>
      );
    }

    case 'push_button': {
      const closed = props.closed === true && !failed;
      const barY = closed ? -3 : -11;
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-30} y1={0} x2={-12} y2={0} />
          <line x1={12} y1={0} x2={30} y2={0} />
          <circle cx={-12} cy={0} r={2.5} fill="#FFFFFF" />
          <circle cx={12} cy={0} r={2.5} fill="#FFFFFF" />
          <line x1={-14} y1={barY} x2={14} y2={barY} stroke={closed ? '#1FA971' : stroke} strokeWidth={1.8} />
          <line x1={0} y1={barY} x2={0} y2={barY - 8} />
          <line x1={-6} y1={barY - 8} x2={6} y2={barY - 8} />
          {renderCharOverlay()}
        </g>
      );
    }

    case 'led': {
      const color = ((props.color as LedColor) || 'red') in LED_MODELS
        ? (props.color as LedColor)
        : 'red';
      const model = LED_MODELS[color];
      const brightness = !failed && showLight ? Math.max(0, telemetry?.ledBrightness ?? 0) : 0;
      const glowRadius = 12 + brightness * 20;
      const glowOpacity = Math.min(0.85, brightness * 0.65);

      return (
        <g>
          {brightness > 0.02 && !isPalette && (
            <circle
              cx={0}
              cy={0}
              r={glowRadius}
              fill={`rgba(${model.glowRgb}, ${glowOpacity.toFixed(2)})`}
              stroke="none"
            />
          )}
          <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1={-30} y1={0} x2={-10} y2={0} />
            <line x1={10} y1={0} x2={30} y2={0} />
            {/* Diode triangle */}
            <polygon
              points="-10,-10 10,0 -10,10"
              fill={
                failed
                  ? CHAR_FILL
                  : brightness > 0.02
                  ? `rgba(${model.glowRgb}, ${(0.25 + brightness * 0.65).toFixed(2)})`
                  : color === 'white'
                  ? '#FFFFFF'
                  : `rgba(${model.glowRgb}, 0.14)`
              }
            />
            {/* Cathode bar */}
            <line x1={10} y1={-10} x2={10} y2={10} />
            {/* Emission arrows */}
            <path d="M 2 -13 L 9 -20 M 9 -20 L 5 -20 M 9 -20 L 9 -16" strokeWidth={1.2} />
            <path d="M 9 -10 L 16 -17 M 16 -17 L 12 -17 M 16 -17 L 16 -13" strokeWidth={1.2} />
          </g>
          {renderCharOverlay()}
        </g>
      );
    }

    case 'fuse':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-40} y1={0} x2={-20} y2={0} />
          <line x1={20} y1={0} x2={40} y2={0} />
          <rect
            x={-20}
            y={-8}
            width={40}
            height={16}
            rx={2}
            fill={failed ? '#FCEBEB' : '#FFFFFF'}
          />
          {!failed ? (
            standard === 'ansi' ? (
              <path d="M -20 0 C -10 -10, 0 10, 0 0 C 0 -10, 10 10, 20 0" />
            ) : (
              <line x1={-20} y1={0} x2={20} y2={0} />
            )
          ) : (
            <path d="M -20 0 L -6 0 M 6 0 L 20 0" stroke={STROKE_FAIL} />
          )}
          {renderCharOverlay()}
        </g>
      );

    case 'voltmeter':
    case 'ammeter': {
      const isVolt = type === 'voltmeter';
      const valText = isPalette
        ? isVolt
          ? 'V'
          : 'A'
        : telemetry
        ? isVolt
          ? formatSIMeter(telemetry.voltageAcross, 'V')
          : formatSIMeter(telemetry.currentThrough, 'A')
        : isVolt
        ? '0.000 V'
        : '0.000 A';

      return (
        <g>
          <line x1={-40} y1={0} x2={-18} y2={0} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={18} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <circle
            cx={0}
            cy={0}
            r={18}
            fill={failed ? '#FCEBEB' : '#FFFFFF'}
            stroke={stroke}
            strokeWidth={sw}
          />
          <text
            x={0}
            y={isPalette ? 4 : -2}
            textAnchor="middle"
            fontSize={isPalette ? 12 : 10}
            fontWeight={700}
            fill={stroke}
          >
            {isVolt ? 'V' : 'A'}
          </text>
          {!isPalette && (
            <text
              x={0}
              y={10}
              textAnchor="middle"
              fontSize={7}
              className="font-mono-num"
              fill="#6C3BE8"
            >
              {valText}
            </text>
          )}
          {/* + / - terminal labels */}
          <text x={-25} y={-4} textAnchor="middle" fontSize={8} fill="#6E6A85">
            +
          </text>
          <text x={25} y={-4} textAnchor="middle" fontSize={8} fill="#6E6A85">
            −
          </text>
          {renderCharOverlay()}
        </g>
      );
    }

    case 'capacitor': {
      const isElec = props.kind === 'electrolytic';
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-30} y1={0} x2={-4} y2={0} />
          <line x1={4} y1={0} x2={30} y2={0} />
          <line x1={-4} y1={-13} x2={-4} y2={13} strokeWidth={1.8} />
          {isElec ? (
            <>
              <path d="M 6 -13 Q 1 0 6 13" strokeWidth={1.8} />
              <path d="M -14 -8 L -8 -8 M -11 -11 L -11 -5" strokeWidth={1.2} />
            </>
          ) : (
            <line x1={4} y1={-13} x2={4} y2={13} strokeWidth={1.8} />
          )}
          {renderCharOverlay()}
        </g>
      );
    }

    case 'inductor':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-40} y1={0} x2={-24} y2={0} />
          <line x1={24} y1={0} x2={40} y2={0} />
          {standard === 'ansi' ? (
            <path d="M -24 0 A 6 7 0 0 1 -12 0 A 6 7 0 0 1 0 0 A 6 7 0 0 1 12 0 A 6 7 0 0 1 24 0" />
          ) : (
            <rect x={-24} y={-6} width={48} height={12} rx={1} fill={failed ? '#FCEBEB' : stroke} />
          )}
          {renderCharOverlay()}
        </g>
      );

    case 'function_gen': {
      const enabled = props.enabled !== false;
      const wf = String(props.waveform ?? 'sine');
      const freq = Number(props.frequency ?? 1000);
      const wavePath =
        wf === 'square'
          ? 'M -18 2 L -14 2 L -14 -5 L -6 -5 L -6 2 L 2 2 L 2 -5 L 10 -5 L 10 2 L 14 2'
          : wf === 'triangle'
          ? 'M -18 2 L -12 -5 L -4 2 L 4 -5 L 12 2 L 15 -1'
          : 'M -18 -1.5 Q -13 -7 -8 -1.5 T 2 -1.5 T 12 -1.5';
      return (
        <g>
          <rect
            x={-30}
            y={-22}
            width={58}
            height={44}
            rx={6}
            fill={failed ? '#FCEBEB' : '#FFFFFF'}
            stroke={stroke}
            strokeWidth={sw}
          />
          <line x1={28} y1={-10} x2={40} y2={-10} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={28} y1={10} x2={40} y2={10} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <circle cx={28} cy={-10} r={2.5} fill="#E5484D" stroke="none" />
          <circle cx={28} cy={10} r={2.5} fill="#1B1530" stroke="none" />
          <rect x={-24} y={-15} width={44} height={18} rx={3} fill="#1B1530" />
          <path
            d={wavePath}
            transform="translate(0, -4)"
            fill="none"
            stroke={enabled ? '#A78BFA' : '#6E6A85'}
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x={-2}
            y={14}
            textAnchor="middle"
            fontSize={7.5}
            fontWeight={600}
            className="font-mono-num"
            fill={enabled ? '#6C3BE8' : '#6E6A85'}
          >
            {enabled ? formatSI(freq, 'Hz') : 'OFF'}
          </text>
          {renderCharOverlay()}
        </g>
      );
    }

    case 'scope_probe': {
      const ch = Number(props.channel ?? 1) as ScopeChannelId;
      const chColor = SCOPE_CHANNEL_COLORS[ch] ?? '#6C3BE8';
      return (
        <g>
          <line x1={-20} y1={0} x2={-8} y2={0} stroke={chColor} strokeWidth={1.8} strokeLinecap="round" />
          <polygon points="-8,0 -2,-5 -2,5" fill={chColor} stroke="none" />
          <rect
            x={-2}
            y={-10}
            width={26}
            height={20}
            rx={5}
            fill="#FFFFFF"
            stroke={selected ? '#6C3BE8' : chColor}
            strokeWidth={1.6}
          />
          <text
            x={11}
            y={3.5}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={700}
            className="font-mono-num"
            fill={chColor}
          >
            CH{ch}
          </text>
        </g>
      );
    }

    case 'signal_diode':
    case 'rectifier_diode':
    case 'zener_diode': {
      const isRect = type === 'rectifier_diode';
      const isZener = type === 'zener_diode';
      const conducting = !failed && (telemetry?.currentThrough ?? 0) > 0.0005;
      const zenerActive = isZener && !failed && (telemetry?.currentThrough ?? 0) < -0.0002;
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-30} y1={0} x2={-9} y2={0} />
          <line x1={9} y1={0} x2={30} y2={0} />
          <polygon
            points="-9,-9 9,0 -9,9"
            fill={
              failed
                ? CHAR_FILL
                : conducting
                ? '#EFEAFD'
                : zenerActive
                ? '#FEF9EC'
                : isRect
                ? '#F6F5FB'
                : '#FFFFFF'
            }
          />
          {isZener ? (
            <path d="M 5 -12 L 9 -9 L 9 9 L 13 12" strokeWidth={1.7} />
          ) : (
            <line x1={9} y1={-9} x2={9} y2={9} strokeWidth={isRect ? 2.4 : 1.7} />
          )}
          {renderCharOverlay()}
        </g>
      );
    }

    case 'npn_bjt':
    case 'pnp_bjt': {
      const isNpn = type === 'npn_bjt';
      const isActiveOrSat =
        !failed && (telemetry?.region === 'ACTIVE' || telemetry?.region === 'SATURATION');
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle
            cx={5}
            cy={0}
            r={19}
            fill={failed ? '#FCEBEB' : isActiveOrSat ? '#EFEAFD' : '#FFFFFF'}
            fillOpacity={failed ? 0.5 : 0.45}
          />
          {/* Base lead & bar */}
          <line x1={-30} y1={0} x2={-2} y2={0} />
          <line x1={-2} y1={-10} x2={-2} y2={10} strokeWidth={2.2} />
          {isNpn ? (
            <>
              {/* Collector top (20,-30) */}
              <polyline points="-2,-5 20,-20 20,-30" />
              {/* Emitter bottom (20,30) with outward arrow */}
              <polyline points="-2,5 20,20 20,30" />
              <polygon points="15,17 9,16 12,11" fill={stroke} stroke="none" />
            </>
          ) : (
            <>
              {/* Emitter top (20,-30) with inward arrow */}
              <polyline points="20,-30 20,-20 -2,-5" />
              <polygon points="2,-8 9,-8 6,-13" fill={stroke} stroke="none" />
              {/* Collector bottom (20,30) */}
              <polyline points="-2,5 20,20 20,30" />
            </>
          )}
          {renderCharOverlay()}
        </g>
      );
    }

    case 'n_mosfet':
    case 'p_mosfet': {
      const isNmos = type === 'n_mosfet';
      const isOn =
        !failed && (telemetry?.region === 'ACTIVE' || telemetry?.region === 'SATURATION');
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle
            cx={5}
            cy={0}
            r={20}
            fill={failed ? '#FCEBEB' : isOn ? '#EFEAFD' : '#FFFFFF'}
            fillOpacity={failed ? 0.5 : 0.45}
          />
          {/* Insulated gate */}
          <line x1={-30} y1={0} x2={-7} y2={0} />
          <line x1={-7} y1={-11} x2={-7} y2={11} strokeWidth={1.7} />
          {/* Broken channel segments */}
          <line x1={-2} y1={-11} x2={-2} y2={-5} strokeWidth={1.8} />
          <line x1={-2} y1={-3} x2={-2} y2={3} strokeWidth={1.8} />
          <line x1={-2} y1={5} x2={-2} y2={11} strokeWidth={1.8} />
          {/* Top lead (D for NMOS, S for PMOS) */}
          <polyline points="20,-30 20,-8 -2,-8" />
          {/* Bottom lead (S for NMOS, D for PMOS) */}
          <polyline points="-2,8 20,8 20,30" />
          {isNmos ? (
            <>
              {/* Substrate tied to source (bottom) with inward arrow */}
              <polyline points="-2,0 11,0 11,8" />
              <polygon points="0,0 6,-3 6,3" fill={stroke} stroke="none" />
            </>
          ) : (
            <>
              {/* Substrate tied to source (top) with outward arrow */}
              <polyline points="-2,0 11,0 11,-8" />
              <polygon points="9,0 3,-3 3,3" fill={stroke} stroke="none" />
            </>
          )}
          {renderCharOverlay()}
        </g>
      );
    }

    case 'op_amp':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Supply rails */}
          <line x1={0} y1={-30} x2={0} y2={-12} />
          <line x1={0} y1={12} x2={0} y2={30} />
          {/* Input & output leads */}
          <line x1={-40} y1={-10} x2={-24} y2={-10} />
          <line x1={-40} y1={10} x2={-24} y2={10} />
          <line x1={26} y1={0} x2={40} y2={0} />
          {/* Triangle body */}
          <polygon
            points="-24,-24 26,0 -24,24"
            fill={failed ? '#FCEBEB' : '#FFFFFF'}
          />
          {/* + and - input glyphs */}
          <path d="M -19 -10 L -13 -10 M -16 -13 L -16 -7" strokeWidth={1.2} />
          <path d="M -19 10 L -13 10" strokeWidth={1.2} />
          <text x={4} y={-19} fontSize={6.5} fill="#6E6A85" stroke="none">
            V+
          </text>
          <text x={4} y={24} fontSize={6.5} fill="#6E6A85" stroke="none">
            V−
          </text>
          {renderCharOverlay()}
        </g>
      );

    case 'logic_gate': {
      const gateType = String(props.gateType ?? 'AND');
      const isInv = gateType === 'NOT' || gateType === 'NAND' || gateType === 'NOR';
      const isOrLike = gateType === 'OR' || gateType === 'NOR' || gateType === 'XOR';
      const isNot = gateType === 'NOT';
      const isHigh = !failed && telemetry?.logicLevel === 'HIGH';
      const bodyFill = failed ? '#FCEBEB' : isHigh ? '#EFEAFD' : '#FFFFFF';
      const outEdgeX = isInv ? 24 : 18;

      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Inputs */}
          {isNot ? (
            <polyline points="-40,-10 -28,-10 -28,0 -18,0" />
          ) : (
            <>
              <line x1={-40} y1={-10} x2={isOrLike ? -18 : -20} y2={-10} />
              <line x1={-40} y1={10} x2={isOrLike ? -18 : -20} y2={10} />
            </>
          )}
          {/* Output */}
          <line x1={outEdgeX} y1={0} x2={40} y2={0} />

          {/* Gate Body */}
          {standard === 'iec' && !isNot ? (
            <rect x={-20} y={-18} width={38} height={36} rx={2} fill={bodyFill} />
          ) : isNot ? (
            <polygon points="-18,-15 16,0 -18,15" fill={bodyFill} />
          ) : isOrLike ? (
            <>
              <path
                d="M -21 -18 Q -12 0 -21 18 L -4 18 Q 10 18 18 0 Q 10 -18 -4 -18 Z"
                fill={bodyFill}
              />
              {gateType === 'XOR' && (
                <path d="M -26 -18 Q -17 0 -26 18" fill="none" />
              )}
            </>
          ) : (
            <path d="M -20 -18 L -2 -18 A 20 18 0 0 1 -2 18 L -20 18 Z" fill={bodyFill} />
          )}

          {/* Inversion bubble */}
          {isInv && (
            <circle cx={20} cy={0} r={3.5} fill="#FFFFFF" stroke={stroke} strokeWidth={1.4} />
          )}

          {/* Crisp function badge inside gate */}
          {!isPalette && (
            <text
              x={isNot ? -7 : -3}
              y={3}
              textAnchor="middle"
              fontSize={7}
              fontWeight={700}
              className="font-mono-num"
              fill={isHigh ? '#6C3BE8' : '#6E6A85'}
              stroke="none"
            >
              {standard === 'iec'
                ? gateType === 'AND' || gateType === 'NAND'
                  ? '&'
                  : gateType === 'XOR'
                  ? '=1'
                  : gateType === 'NOT'
                  ? '1'
                  : '≥1'
                : gateType}
            </text>
          )}
          {renderCharOverlay()}
        </g>
      );
    }

    case 'dc_motor': {
      const angle = Number(telemetry?.motorAngleDeg ?? 0);
      const spinning = !failed && Math.abs(telemetry?.motorRpm ?? 0) >= 5;
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-40} y1={0} x2={-22} y2={0} />
          <line x1={22} y1={0} x2={40} y2={0} />
          {/* Commutator brushes */}
          <rect x={-22} y={-6} width={5} height={12} fill={stroke} />
          <rect x={17} y={-6} width={5} height={12} fill={stroke} />
          {/* Housing */}
          <circle
            cx={0}
            cy={0}
            r={18}
            fill={failed ? '#FCEBEB' : spinning ? '#EFEAFD' : '#FFFFFF'}
          />
          {/* Rotating rotor cross behind M */}
          <g transform={`rotate(${angle.toFixed(1)})`} opacity={spinning ? 0.5 : 0.25}>
            <line x1={0} y1={-14} x2={0} y2={14} stroke="#6C3BE8" strokeWidth={1.4} />
            <line x1={-14} y1={0} x2={14} y2={0} stroke="#6C3BE8" strokeWidth={1.4} />
          </g>
          <text
            x={0}
            y={4}
            textAnchor="middle"
            fontSize={12}
            fontWeight={700}
            fill={stroke}
            stroke="none"
          >
            M
          </text>
          <text x={-28} y={-5} textAnchor="middle" fontSize={8} fill="#6E6A85" stroke="none">
            +
          </text>
          <text x={28} y={-5} textAnchor="middle" fontSize={8} fill="#6E6A85" stroke="none">
            −
          </text>
          {renderCharOverlay()}
        </g>
      );
    }

    case 'relay': {
      const energized = !failed && Boolean(telemetry?.relayClosed);
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Outer relay package outline */}
          <rect
            x={-32}
            y={-26}
            width={64}
            height={52}
            rx={4}
            fill={failed ? '#FCEBEB' : '#FFFFFF'}
            stroke="#9C96B0"
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          {/* Coil side */}
          <polyline points="-40,-20 -20,-20 -20,-12" />
          <polyline points="-20,12 -20,20 -40,20" />
          <rect
            x={-26}
            y={-12}
            width={12}
            height={24}
            rx={1.5}
            fill={energized ? '#EFEAFD' : '#F6F5FB'}
          />
          <line x1={-26} y1={-4} x2={-14} y2={4} strokeWidth={1} />
          <line x1={-26} y1={4} x2={-14} y2={12} strokeWidth={1} />
          <line x1={-26} y1={-12} x2={-14} y2={-4} strokeWidth={1} />

          {/* Mechanical coupling link */}
          <line x1={-12} y1={0} x2={13} y2={0} stroke="#6E6A85" strokeWidth={1.1} strokeDasharray="2 2" />

          {/* Contact side: NO (40,-20), COM (40,0), NC (40,20) */}
          <line x1={12} y1={-20} x2={40} y2={-20} />
          <line x1={26} y1={0} x2={40} y2={0} />
          <line x1={12} y1={20} x2={40} y2={20} />
          <circle cx={12} cy={-20} r={2.2} fill="#FFFFFF" />
          <circle cx={26} cy={0} r={2.4} fill="#FFFFFF" />
          <circle cx={12} cy={20} r={2.2} fill="#FFFFFF" />

          {/* Armature wiper */}
          <line
            x1={26}
            y1={0}
            x2={12}
            y2={energized ? -18 : 18}
            stroke={energized ? '#1FA971' : stroke}
            strokeWidth={1.9}
          />
          {!isPalette && (
            <>
              <text x={6} y={-17} textAnchor="end" fontSize={6.5} fill="#6E6A85" stroke="none">
                NO
              </text>
              <text x={6} y={22} textAnchor="end" fontSize={6.5} fill="#6E6A85" stroke="none">
                NC
              </text>
            </>
          )}
          {renderCharOverlay()}
        </g>
      );
    }

    case 'buzzer': {
      const active = !failed && Boolean(telemetry?.buzzerActive);
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={-30} y1={0} x2={-14} y2={0} />
          <line x1={14} y1={0} x2={30} y2={0} />
          {/* Piezo transducer body + horn */}
          <rect
            x={-14}
            y={-8}
            width={16}
            height={16}
            rx={1.5}
            fill={failed ? '#FCEBEB' : active ? '#EFEAFD' : '#FFFFFF'}
          />
          <polygon
            points="2,-8 14,-15 14,15 2,8"
            fill={failed ? '#FCEBEB' : active ? '#EFEAFD' : '#FFFFFF'}
          />
          <text x={-21} y={-5} textAnchor="middle" fontSize={8} fill="#6E6A85" stroke="none">
            +
          </text>
          {active && !isPalette && (
            <g stroke="#6C3BE8" strokeWidth={1.3}>
              <path d="M 18 -6 Q 22 0 18 6" />
              <path d="M 22 -10 Q 28 0 22 10" />
            </g>
          )}
          {renderCharOverlay()}
        </g>
      );
    }

    case 'rv32i_mcu':
    case 'mcs51_mcu': {
      const isRisc = type === 'rv32i_mcu';
      if (isPalette) {
        return (
          <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {[-12, -4, 4, 12].map((py) => (
              <React.Fragment key={py}>
                <line x1={-32} y1={py} x2={-22} y2={py} />
                <line x1={22} y1={py} x2={32} y2={py} />
              </React.Fragment>
            ))}
            <rect x={-22} y={-20} width={44} height={40} rx={3} fill="#FFFFFF" />
            <path d="M -5 -20 A 5 5 0 0 0 5 -20" />
            <text
              x={0}
              y={2}
              textAnchor="middle"
              fontSize={9}
              fontWeight={700}
              className="font-mono-num"
              fill="#6C3BE8"
              stroke="none"
            >
              {isRisc ? 'RV32I' : '8051'}
            </text>
            <text
              x={0}
              y={12}
              textAnchor="middle"
              fontSize={6.5}
              fill="#6E6A85"
              stroke="none"
            >
              {isRisc ? 'RISC' : 'CISC'}
            </text>
          </g>
        );
      }

      const snap = telemetry?.mcu;
      const failedSet = new Set(telemetry?.failedPins ?? []);
      const clockHz = Number(props.clockHz ?? 10000);
      const isBor = Boolean(snap?.brownOut);
      const isSleep = Boolean(snap?.sleeping) && !isBor;
      const isHalt = Boolean(snap?.halted) && !isBor;
      const statusText = failed
        ? 'FAILED'
        : isBor
        ? 'BROWN-OUT'
        : isSleep
        ? 'SLEEP'
        : isHalt
        ? 'HALT'
        : snap
        ? `RUN`
        : 'READY';
      const statusColor = failed || isBor ? '#E5484D' : isSleep ? '#E8A317' : isHalt ? '#9C96B0' : '#34D399';

      const leftPins = [
        { id: 'vcc', label: 'VCC', dy: -50 },
        { id: 'gnd', label: 'GND', dy: -30 },
        { id: 'a0', label: 'ADC0', dy: -10 },
        { id: 'a1', label: 'ADC1', dy: 10 },
        { id: 'rx', label: 'RX', dy: 30 },
        { id: 'tx', label: 'TX', dy: 50 },
      ];
      const rightPins = [
        { id: 'p0', label: isRisc ? 'P0' : 'P1.0', dy: -70 },
        { id: 'p1', label: isRisc ? 'P1' : 'P1.1', dy: -50 },
        { id: 'p2', label: isRisc ? 'P2/PWM0' : 'P1.2/PWM', dy: -30 },
        { id: 'p3', label: isRisc ? 'P3/PWM1' : 'P1.3/PWM', dy: -10 },
        { id: 'p4', label: isRisc ? 'P4/INT0' : 'P1.4/INT0', dy: 10 },
        { id: 'p5', label: isRisc ? 'P5' : 'P1.5', dy: 30 },
        { id: 'p6', label: isRisc ? 'P6' : 'P1.6', dy: 50 },
        { id: 'p7', label: isRisc ? 'P7' : 'P1.7', dy: 70 },
      ];

      return (
        <g>
          {/* IC Body */}
          <rect
            x={-48}
            y={-80}
            width={96}
            height={160}
            rx={5}
            fill={failed ? '#FCEBEB' : '#FFFFFF'}
            stroke={stroke}
            strokeWidth={sw}
          />
          {/* Orientation notch */}
          <path d="M -9 -80 A 9 9 0 0 0 9 -80" fill="none" stroke={stroke} strokeWidth={1.3} />

          {/* Left Pins & Labels */}
          {leftPins.map((p) => {
            const burnt = failedSet.has(p.id);
            return (
              <g key={p.id}>
                <line
                  x1={-60}
                  y1={p.dy}
                  x2={-48}
                  y2={p.dy}
                  stroke={burnt ? STROKE_FAIL : stroke}
                  strokeWidth={sw}
                  strokeLinecap="round"
                />
                {burnt && (
                  <path
                    d={`M -57 ${p.dy - 3} L -51 ${p.dy + 3} M -51 ${p.dy - 3} L -57 ${p.dy + 3}`}
                    stroke={STROKE_FAIL}
                    strokeWidth={1.5}
                  />
                )}
                <text
                  x={-44}
                  y={p.dy + 2.5}
                  textAnchor="start"
                  fontSize={6.3}
                  fontWeight={600}
                  className="font-mono-num"
                  fill={burnt ? STROKE_FAIL : p.id === 'vcc' ? '#E5484D' : '#6E6A85'}
                >
                  {p.label}
                </text>
              </g>
            );
          })}

          {/* Right Pins & Labels */}
          {rightPins.map((p, idx) => {
            const burnt = failedSet.has(p.id);
            const isOut = snap ? Boolean((snap.gpioDir >> idx) & 1) : false;
            const isPwm =
              snap &&
              ((idx === 2 && (snap.pwmEnabled & 1)) || (idx === 3 && (snap.pwmEnabled & 2)));
            const isHigh = snap ? Boolean((snap.gpioOut >> idx) & 1) : false;
            const dotColor = burnt
              ? STROKE_FAIL
              : isPwm
              ? '#6C3BE8'
              : isOut && isHigh && !isBor
              ? '#1FA971'
              : null;
            return (
              <g key={p.id}>
                <line
                  x1={48}
                  y1={p.dy}
                  x2={60}
                  y2={p.dy}
                  stroke={burnt ? STROKE_FAIL : stroke}
                  strokeWidth={sw}
                  strokeLinecap="round"
                />
                {burnt && (
                  <path
                    d={`M 51 ${p.dy - 3} L 57 ${p.dy + 3} M 57 ${p.dy - 3} L 51 ${p.dy + 3}`}
                    stroke={STROKE_FAIL}
                    strokeWidth={1.5}
                  />
                )}
                {dotColor && (
                  <circle cx={44.5} cy={p.dy} r={2} fill={dotColor} />
                )}
                <text
                  x={dotColor ? 40 : 44}
                  y={p.dy + 2.5}
                  textAnchor="end"
                  fontSize={6.2}
                  fontWeight={600}
                  className="font-mono-num"
                  fill={burnt ? STROKE_FAIL : '#1B1530'}
                >
                  {p.label}
                </text>
              </g>
            );
          })}

          {/* Center Architecture + Status Readout */}
          <text
            x={-2}
            y={-56}
            textAnchor="middle"
            fontSize={9.5}
            fontWeight={700}
            className="font-mono-num"
            fill={failed ? STROKE_FAIL : '#6C3BE8'}
          >
            {isRisc ? 'RV32I' : '8051'}
          </text>
          <text x={-2} y={-46} textAnchor="middle" fontSize={6.5} fontWeight={600} fill="#6E6A85">
            {isRisc ? 'RISC MCU' : 'CISC MCU'}
          </text>

          <rect x={-26} y={-28} width={48} height={42} rx={4} fill="#1B1530" />
          <text
            x={-2}
            y={-15}
            textAnchor="middle"
            fontSize={7.2}
            fontWeight={700}
            className="font-mono-num"
            fill={statusColor}
          >
            {statusText}
          </text>
          <text x={-2} y={-3} textAnchor="middle" fontSize={6.8} className="font-mono-num" fill="#FFFFFF">
            {snap ? `0x${snap.pc.toString(16).padStart(4, '0').toUpperCase()}` : '0x0000'}
          </text>
          <text x={-2} y={8} textAnchor="middle" fontSize={6.2} className="font-mono-num" fill="#A78BFA">
            {formatSI(clockHz, 'Hz')}
          </text>

          {renderCharOverlay()}
        </g>
      );
    }
  }
};
