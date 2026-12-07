import React from 'react';
import type { McuArch, McuSnapshot, McuTraceEntry } from '../cpu/types';

interface ArchitectureBlockDiagramProps {
  arch: McuArch;
  latestEntry: McuTraceEntry | null;
  snapshot?: McuSnapshot;
  isAnimated?: boolean;
  mcsClockMode?: '12t' | '1t';
}

interface BlockStyle {
  fill: string;
  stroke: string;
  titleColor: string;
  subColor: string;
  strokeWidth: number;
}

function blockColors(active: boolean, tone: 'accent' | 'green' | 'amber' = 'accent'): BlockStyle {
  if (!active) {
    return {
      fill: '#FFFFFF',
      stroke: '#DCD7EC',
      titleColor: '#1B1530',
      subColor: '#6E6A85',
      strokeWidth: 1.25,
    };
  }
  if (tone === 'green') {
    return {
      fill: '#EFFAF5',
      stroke: '#1FA971',
      titleColor: '#116944',
      subColor: '#158457',
      strokeWidth: 2,
    };
  }
  if (tone === 'amber') {
    return {
      fill: '#FEF9EC',
      stroke: '#E8A317',
      titleColor: '#8F5F04',
      subColor: '#B57B0A',
      strokeWidth: 2,
    };
  }
  return {
    fill: '#EFEAFD',
    stroke: '#6C3BE8',
    titleColor: '#4820B0',
    subColor: '#6C3BE8',
    strokeWidth: 2,
  };
}

export const ArchitectureBlockDiagram: React.FC<ArchitectureBlockDiagramProps> = ({
  arch,
  latestEntry,
  snapshot,
  isAnimated = true,
  mcsClockMode = '12t',
}) => {
  const busClass = (active: boolean) =>
    active && isAnimated ? 'bus-flow-active' : undefined;

  if (arch === 'rv32i') {
    const pcVal = snapshot ? `0x${snapshot.pc.toString(16).padStart(4, '0').toUpperCase()}` : '0x0000';
    const instrActive = Boolean(latestEntry);
    const aluActive = Boolean(latestEntry?.aluActive);
    const regReadActive = Boolean(latestEntry && ((latestEntry.rs1 ?? 0) > 0 || (latestEntry.rs2 ?? 0) > 0));
    const regWriteActive = Boolean(latestEntry?.regWriteActive);
    const branchActive = Boolean(latestEntry?.isBranch || latestEntry?.isJump);
    const branchTaken = Boolean(latestEntry?.branchTaken);
    const ramActive = latestEntry?.memAccess === 'ram_r' || latestEntry?.memAccess === 'ram_w';
    const mmioActive = latestEntry?.memAccess === 'mmio_r' || latestEntry?.memAccess === 'mmio_w';
    const memActive = Boolean(latestEntry?.isLoad || latestEntry?.isStore || ramActive || mmioActive);

    const sPc = blockColors(instrActive, 'accent');
    const sRom = blockColors(instrActive, 'accent');
    const sDec = blockColors(instrActive, 'accent');
    const sBr = blockColors(branchActive, branchTaken ? 'amber' : 'accent');
    const sReg = blockColors(regReadActive || regWriteActive, regWriteActive ? 'green' : 'accent');
    const sAlu = blockColors(aluActive, 'accent');
    const sRam = blockColors(ramActive, 'green');
    const sMmio = blockColors(mmioActive, 'amber');
    const sWb = blockColors(regWriteActive, 'green');

    return (
      <svg
        viewBox="0 0 820 225"
        className="h-full w-full select-none"
        role="img"
        aria-label="RV32I 5-Stage RISC Core Block Diagram"
      >
        <defs>
          <marker id="rv-arr-idle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#C4BDD8" />
          </marker>
          <marker id="rv-arr-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#6C3BE8" />
          </marker>
          <marker id="rv-arr-grn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#1FA971" />
          </marker>
          <marker id="rv-arr-amb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#E8A317" />
          </marker>
        </defs>

        {/* Stage lane backdrop */}
        {[
          { x: 12, w: 196, label: 'IF · Fetch' },
          { x: 214, w: 170, label: 'ID · Decode / Reg' },
          { x: 390, w: 138, label: 'EX · Execute' },
          { x: 534, w: 172, label: 'MEM · SRAM / MMIO' },
          { x: 712, w: 96, label: 'WB' },
        ].map((st) => (
          <g key={st.label}>
            <rect x={st.x} y={10} width={st.w} height={205} rx={8} fill="#F9F8FD" stroke="#EBE7F6" strokeWidth={1} />
            <text x={st.x + 8} y={25} fontSize="9.5" fontWeight="700" fill="#6E6A85" letterSpacing="0.06em">
              {st.label}
            </text>
          </g>
        ))}

        {/* Buses */}
        {/* PC -> ROM */}
        <path
          d="M 88 86 L 112 86"
          fill="none"
          stroke={instrActive ? '#6C3BE8' : '#C4BDD8'}
          strokeWidth={instrActive ? 2.2 : 1.4}
          className={busClass(instrActive)}
          markerEnd={instrActive ? 'url(#rv-arr-acc)' : 'url(#rv-arr-idle)'}
        />
        {/* ROM -> Decoder */}
        <path
          d="M 196 86 L 226 86"
          fill="none"
          stroke={instrActive ? '#6C3BE8' : '#C4BDD8'}
          strokeWidth={instrActive ? 2.2 : 1.4}
          className={busClass(instrActive)}
          markerEnd={instrActive ? 'url(#rv-arr-acc)' : 'url(#rv-arr-idle)'}
        />
        {/* Decoder -> RegFile */}
        <path
          d="M 300 108 L 300 132"
          fill="none"
          stroke={regReadActive ? '#6C3BE8' : '#C4BDD8'}
          strokeWidth={regReadActive ? 2.1 : 1.3}
          className={busClass(regReadActive)}
          markerEnd={regReadActive ? 'url(#rv-arr-acc)' : 'url(#rv-arr-idle)'}
        />
        {/* RegFile -> ALU */}
        <path
          d="M 374 156 L 404 110"
          fill="none"
          stroke={aluActive ? '#6C3BE8' : '#C4BDD8'}
          strokeWidth={aluActive ? 2.2 : 1.3}
          className={busClass(aluActive)}
          markerEnd={aluActive ? 'url(#rv-arr-acc)' : 'url(#rv-arr-idle)'}
        />
        {/* Decoder -> Branch Unit */}
        <path
          d="M 374 68 L 404 68"
          fill="none"
          stroke={branchActive ? '#E8A317' : '#C4BDD8'}
          strokeWidth={branchActive ? 2.2 : 1.3}
          className={busClass(branchActive)}
          markerEnd={branchActive ? 'url(#rv-arr-amb)' : 'url(#rv-arr-idle)'}
        />
        {/* Branch target feedback -> PC */}
        <path
          d="M 459 42 L 459 32 L 54 32 L 54 60"
          fill="none"
          stroke={branchTaken ? '#E8A317' : '#DCD7EC'}
          strokeWidth={branchTaken ? 2 : 1.1}
          className={busClass(branchTaken)}
          markerEnd={branchTaken ? 'url(#rv-arr-amb)' : 'url(#rv-arr-idle)'}
        />
        {/* ALU -> SRAM */}
        <path
          d="M 516 98 L 548 76"
          fill="none"
          stroke={ramActive ? '#1FA971' : '#C4BDD8'}
          strokeWidth={ramActive ? 2.2 : 1.3}
          className={busClass(ramActive)}
          markerEnd={ramActive ? 'url(#rv-arr-grn)' : 'url(#rv-arr-idle)'}
        />
        {/* ALU -> MMIO */}
        <path
          d="M 516 112 L 548 148"
          fill="none"
          stroke={mmioActive ? '#E8A317' : '#C4BDD8'}
          strokeWidth={mmioActive ? 2.2 : 1.3}
          className={busClass(mmioActive)}
          markerEnd={mmioActive ? 'url(#rv-arr-amb)' : 'url(#rv-arr-idle)'}
        />
        {/* ALU bypass -> WB */}
        <path
          d="M 516 105 L 722 105"
          fill="none"
          stroke={aluActive && !memActive && regWriteActive ? '#1FA971' : '#C4BDD8'}
          strokeWidth={aluActive && !memActive && regWriteActive ? 2.2 : 1.3}
          className={busClass(aluActive && !memActive && regWriteActive)}
          markerEnd={aluActive && !memActive && regWriteActive ? 'url(#rv-arr-grn)' : 'url(#rv-arr-idle)'}
        />
        {/* MEM -> WB */}
        <path
          d="M 692 76 L 722 96"
          fill="none"
          stroke={ramActive && regWriteActive ? '#1FA971' : '#C4BDD8'}
          strokeWidth={ramActive && regWriteActive ? 2.1 : 1.2}
          className={busClass(ramActive && regWriteActive)}
          markerEnd={ramActive && regWriteActive ? 'url(#rv-arr-grn)' : 'url(#rv-arr-idle)'}
        />
        <path
          d="M 692 148 L 722 114"
          fill="none"
          stroke={mmioActive && regWriteActive ? '#1FA971' : '#C4BDD8'}
          strokeWidth={mmioActive && regWriteActive ? 2.1 : 1.2}
          className={busClass(mmioActive && regWriteActive)}
          markerEnd={mmioActive && regWriteActive ? 'url(#rv-arr-grn)' : 'url(#rv-arr-idle)'}
        />
        {/* WB -> RegFile feedback */}
        <path
          d="M 760 132 L 760 198 L 300 198 L 300 184"
          fill="none"
          stroke={regWriteActive ? '#1FA971' : '#DCD7EC'}
          strokeWidth={regWriteActive ? 2.1 : 1.2}
          className={busClass(regWriteActive)}
          markerEnd={regWriteActive ? 'url(#rv-arr-grn)' : 'url(#rv-arr-idle)'}
        />

        {/* Blocks */}
        <g>
          <rect x={22} y={62} width={66} height={48} rx={7} fill={sPc.fill} stroke={sPc.stroke} strokeWidth={sPc.strokeWidth} />
          <text x={55} y={82} textAnchor="middle" fontSize="11" fontWeight="700" fill={sPc.titleColor}>PC</text>
          <text x={55} y={97} textAnchor="middle" fontSize="9.5" className="font-mono-num" fill={sPc.subColor}>{pcVal}</text>
        </g>

        <g>
          <rect x={114} y={56} width={82} height={60} rx={7} fill={sRom.fill} stroke={sRom.stroke} strokeWidth={sRom.strokeWidth} />
          <text x={155} y={80} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sRom.titleColor}>4 KB ROM</text>
          <text x={155} y={96} textAnchor="middle" fontSize="9" fill={sRom.subColor}>32-bit Fetch</text>
        </g>

        <g>
          <rect x={228} y={50} width={144} height={56} rx={7} fill={sDec.fill} stroke={sDec.stroke} strokeWidth={sDec.strokeWidth} />
          <text x={300} y={71} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sDec.titleColor}>RV32I Decoder</text>
          <text x={300} y={87} textAnchor="middle" fontSize="9" className="font-mono-num" fill={sDec.subColor}>
            {latestEntry ? latestEntry.mnemonic.slice(0, 18) : 'Fixed 32-bit IR'}
          </text>
        </g>

        <g>
          <rect x={228} y={132} width={144} height={50} rx={7} fill={sReg.fill} stroke={sReg.stroke} strokeWidth={sReg.strokeWidth} />
          <text x={300} y={153} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sReg.titleColor}>32x32 RegFile</text>
          <text x={300} y={169} textAnchor="middle" fontSize="9" className="font-mono-num" fill={sReg.subColor}>
            {latestEntry?.rd ? `rd=x${latestEntry.rd}` : 'x0..x31 Dual Read'}
          </text>
        </g>

        <g>
          <rect x={404} y={42} width={112} height={40} rx={7} fill={sBr.fill} stroke={sBr.stroke} strokeWidth={sBr.strokeWidth} />
          <text x={460} y={59} textAnchor="middle" fontSize="10" fontWeight="700" fill={sBr.titleColor}>Branch / Jump</text>
          <text x={460} y={73} textAnchor="middle" fontSize="8.8" fill={sBr.subColor}>
            {branchTaken ? 'Taken (+Flush)' : branchActive ? 'Not Taken' : 'PC + imm'}
          </text>
        </g>

        <g>
          <rect x={404} y={90} width={112} height={54} rx={7} fill={sAlu.fill} stroke={sAlu.stroke} strokeWidth={sAlu.strokeWidth} />
          <text x={460} y={113} textAnchor="middle" fontSize="11" fontWeight="700" fill={sAlu.titleColor}>32-bit ALU</text>
          <text x={460} y={129} textAnchor="middle" fontSize="9" fill={sAlu.subColor}>
            {aluActive ? 'Active (EX)' : 'Add/Logic/Addr'}
          </text>
        </g>

        <g>
          <rect x={548} y={48} width={144} height={52} rx={7} fill={sRam.fill} stroke={sRam.stroke} strokeWidth={sRam.strokeWidth} />
          <text x={620} y={70} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sRam.titleColor}>1 KB SRAM</text>
          <text x={620} y={85} textAnchor="middle" fontSize="9" className="font-mono-num" fill={sRam.subColor}>
            {ramActive ? (latestEntry?.memAccess === 'ram_w' ? 'MEM Store' : 'MEM Load') : '0x20000000'}
          </text>
        </g>

        <g>
          <rect x={548} y={116} width={144} height={56} rx={7} fill={sMmio.fill} stroke={sMmio.stroke} strokeWidth={sMmio.strokeWidth} />
          <text x={620} y={138} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sMmio.titleColor}>MMIO Bus</text>
          <text x={620} y={154} textAnchor="middle" fontSize="8.8" fill={sMmio.subColor}>
            {mmioActive ? 'GPIO / PWM / UART' : '0x40000000 Periph'}
          </text>
        </g>

        <g>
          <rect x={722} y={78} width={76} height={54} rx={7} fill={sWb.fill} stroke={sWb.stroke} strokeWidth={sWb.strokeWidth} />
          <text x={760} y={101} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sWb.titleColor}>WB Mux</text>
          <text x={760} y={116} textAnchor="middle" fontSize="8.8" fill={sWb.subColor}>
            {regWriteActive ? 'Write rd' : 'Idle'}
          </text>
        </g>
      </svg>
    );
  }

  // 8051 CISC Block Diagram
  const pcVal = snapshot ? `0x${snapshot.pc.toString(16).padStart(4, '0').toUpperCase()}` : '0x0000';
  const fetchActive = Boolean(latestEntry);
  const cat = latestEntry?.ciscCategory;
  const aluActive = cat === 'alu' || cat === 'muldiv';
  const bitActive = Boolean(latestEntry?.usesBitUnit || cat === 'bit');
  const dptrActive = Boolean(latestEntry?.usesDptr);
  const ramActive = Boolean(latestEntry?.usesRam || cat === 'stack');
  const sfrActive = Boolean(latestEntry?.usesSfr);
  const ctrlActive = cat === 'branch' || cat === 'stack';

  const sPc = blockColors(fetchActive, dptrActive ? 'amber' : 'accent');
  const sRom = blockColors(fetchActive, 'accent');
  const sSeq = blockColors(fetchActive, ctrlActive ? 'amber' : 'accent');
  const sAlu = blockColors(aluActive, cat === 'muldiv' ? 'amber' : 'accent');
  const sAcc = blockColors(aluActive || cat === 'mov', 'green');
  const sBit = blockColors(bitActive, 'green');
  const sRam = blockColors(ramActive, 'accent');
  const sSfr = blockColors(sfrActive, 'amber');

  return (
    <svg
      viewBox="0 0 820 225"
      className="h-full w-full select-none"
      role="img"
      aria-label="8051 CISC Core Block Diagram"
    >
      <defs>
        <marker id="c51-arr-idle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#C4BDD8" />
        </marker>
        <marker id="c51-arr-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#6C3BE8" />
        </marker>
        <marker id="c51-arr-grn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#1FA971" />
        </marker>
        <marker id="c51-arr-amb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#E8A317" />
        </marker>
      </defs>

      <rect x={12} y={10} width={250} height={205} rx={8} fill="#F9F8FD" stroke="#EBE7F6" strokeWidth={1} />
      <text x={22} y={25} fontSize="9.5" fontWeight="700" fill="#6E6A85" letterSpacing="0.06em">
        FETCH &amp; MICROSEQUENCER
      </text>

      <rect x={268} y={10} width={274} height={205} rx={8} fill="#F9F8FD" stroke="#EBE7F6" strokeWidth={1} />
      <text x={278} y={25} fontSize="9.5" fontWeight="700" fill="#6E6A85" letterSpacing="0.06em">
        8-BIT CISC EXECUTION CORE
      </text>

      <rect x={548} y={10} width={260} height={205} rx={8} fill="#F9F8FD" stroke="#EBE7F6" strokeWidth={1} />
      <text x={558} y={25} fontSize="9.5" fontWeight="700" fill="#6E6A85" letterSpacing="0.06em">
        INTERNAL RAM &amp; SFR PERIPHERALS
      </text>

      {/* Buses */}
      <path
        d="M 106 66 L 130 66"
        fill="none"
        stroke={fetchActive ? '#6C3BE8' : '#C4BDD8'}
        strokeWidth={fetchActive ? 2.1 : 1.3}
        className={busClass(fetchActive)}
        markerEnd={fetchActive ? 'url(#c51-arr-acc)' : 'url(#c51-arr-idle)'}
      />
      <path
        d="M 190 92 L 190 120"
        fill="none"
        stroke={fetchActive ? '#6C3BE8' : '#C4BDD8'}
        strokeWidth={fetchActive ? 2.1 : 1.3}
        className={busClass(fetchActive)}
        markerEnd={fetchActive ? 'url(#c51-arr-acc)' : 'url(#c51-arr-idle)'}
      />
      {/* Sequencer -> ALU */}
      <path
        d="M 248 148 L 284 78"
        fill="none"
        stroke={aluActive ? '#6C3BE8' : '#C4BDD8'}
        strokeWidth={aluActive ? 2.1 : 1.3}
        className={busClass(aluActive)}
        markerEnd={aluActive ? 'url(#c51-arr-acc)' : 'url(#c51-arr-idle)'}
      />
      {/* Sequencer -> Bit Proc */}
      <path
        d="M 248 164 L 284 164"
        fill="none"
        stroke={bitActive ? '#1FA971' : '#C4BDD8'}
        strokeWidth={bitActive ? 2.2 : 1.3}
        className={busClass(bitActive)}
        markerEnd={bitActive ? 'url(#c51-arr-grn)' : 'url(#c51-arr-idle)'}
      />
      {/* ALU <-> ACC/B */}
      <path
        d="M 412 72 L 434 72"
        fill="none"
        stroke={aluActive ? '#1FA971' : '#C4BDD8'}
        strokeWidth={aluActive ? 2.2 : 1.3}
        className={busClass(aluActive)}
        markerEnd={aluActive ? 'url(#c51-arr-grn)' : 'url(#c51-arr-idle)'}
      />
      {/* Core -> IRAM */}
      <path
        d="M 530 72 L 566 72"
        fill="none"
        stroke={ramActive ? '#6C3BE8' : '#C4BDD8'}
        strokeWidth={ramActive ? 2.2 : 1.3}
        className={busClass(ramActive)}
        markerEnd={ramActive ? 'url(#c51-arr-acc)' : 'url(#c51-arr-idle)'}
      />
      {/* Core / Bit -> SFR */}
      <path
        d="M 530 156 L 566 156"
        fill="none"
        stroke={sfrActive ? '#E8A317' : '#C4BDD8'}
        strokeWidth={sfrActive ? 2.2 : 1.3}
        className={busClass(sfrActive)}
        markerEnd={sfrActive ? 'url(#c51-arr-amb)' : 'url(#c51-arr-idle)'}
      />

      {/* Blocks */}
      <g>
        <rect x={22} y={40} width={84} height={52} rx={7} fill={sPc.fill} stroke={sPc.stroke} strokeWidth={sPc.strokeWidth} />
        <text x={64} y={61} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sPc.titleColor}>PC / DPTR</text>
        <text x={64} y={77} textAnchor="middle" fontSize="9.5" className="font-mono-num" fill={sPc.subColor}>{pcVal}</text>
      </g>

      <g>
        <rect x={132} y={40} width={116} height={52} rx={7} fill={sRom.fill} stroke={sRom.stroke} strokeWidth={sRom.strokeWidth} />
        <text x={190} y={61} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sRom.titleColor}>4 KB Code ROM</text>
        <text x={190} y={77} textAnchor="middle" fontSize="9" className="font-mono-num" fill={sRom.subColor}>
          {latestEntry ? `${latestEntry.bytes} B fetch` : '1-3 B Variable'}
        </text>
      </g>

      <g>
        <rect x={22} y={120} width={226} height={72} rx={7} fill={sSeq.fill} stroke={sSeq.stroke} strokeWidth={sSeq.strokeWidth} />
        <text x={135} y={142} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sSeq.titleColor}>
          Microcode Control (1/2/4 MC)
        </text>
        <text x={135} y={160} textAnchor="middle" fontSize="9.5" className="font-mono-num" fill={sSeq.subColor}>
          {latestEntry
            ? `${latestEntry.mnemonic.slice(0, 22)} · ${latestEntry.baseCycles} MC`
            : mcsClockMode === '12t'
            ? 'S1..S6 (12 Osc Clocks / MC)'
            : '1T Mode (1 Clock / MC)'}
        </text>
        <text x={135} y={177} textAnchor="middle" fontSize="8.8" fill={sSeq.subColor}>
          {latestEntry
            ? `${latestEntry.baseCycles * (mcsClockMode === '12t' ? 12 : 1)} ${mcsClockMode === '12t' ? 'T-states (12T mode)' : 'clocks (1T mode)'}`
            : 'Variable-length CISC decode'}
        </text>
      </g>

      <g>
        <rect x={284} y={44} width={128} height={64} rx={7} fill={sAlu.fill} stroke={sAlu.stroke} strokeWidth={sAlu.strokeWidth} />
        <text x={348} y={66} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sAlu.titleColor}>8-bit ALU</text>
        <text x={348} y={82} textAnchor="middle" fontSize="9" fill={sAlu.subColor}>
          {cat === 'muldiv' ? '4 MC MUL/DIV' : 'ADD/SUBB/Logic'}
        </text>
        <text x={348} y={96} textAnchor="middle" fontSize="8.5" fill={sAlu.subColor}>Updates PSW Flags</text>
      </g>

      <g>
        <rect x={436} y={44} width={94} height={64} rx={7} fill={sAcc.fill} stroke={sAcc.stroke} strokeWidth={sAcc.strokeWidth} />
        <text x={483} y={66} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sAcc.titleColor}>ACC / B / PSW</text>
        <text x={483} y={84} textAnchor="middle" fontSize="9" className="font-mono-num" fill={sAcc.subColor}>
          {snapshot ? `A=0x${(snapshot.registers[0]?.value ?? 0).toString(16).padStart(2, '0').toUpperCase()}` : 'Accumulator'}
        </text>
      </g>

      <g>
        <rect x={284} y={134} width={246} height={58} rx={7} fill={sBit.fill} stroke={sBit.stroke} strokeWidth={sBit.strokeWidth} />
        <text x={407} y={157} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sBit.titleColor}>
          Boolean Bit Processor (1-bit Engine)
        </text>
        <text x={407} y={175} textAnchor="middle" fontSize="9" fill={sBit.subColor}>
          {bitActive ? 'Single-cycle SETB / CLR / CPL / JB' : 'Direct bit-addr SFR & IRAM (CY carry)'}
        </text>
      </g>

      <g>
        <rect x={566} y={44} width={228} height={64} rx={7} fill={sRam.fill} stroke={sRam.stroke} strokeWidth={sRam.strokeWidth} />
        <text x={680} y={66} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sRam.titleColor}>128 B Internal RAM</text>
        <text x={680} y={83} textAnchor="middle" fontSize="9" fill={sRam.subColor}>
          {ramActive ? 'Direct / Bank R0-R7 / Stack SP' : '0x00..0x1F Banks · 0x20..0x7F Data'}
        </text>
      </g>

      <g>
        <rect x={566} y={128} width={228} height={64} rx={7} fill={sSfr.fill} stroke={sSfr.stroke} strokeWidth={sSfr.strokeWidth} />
        <text x={680} y={150} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={sSfr.titleColor}>SFRs &amp; Integrated Peripherals</text>
        <text x={680} y={168} textAnchor="middle" fontSize="9" fill={sSfr.subColor}>
          {sfrActive ? 'SFR R/W Active (P1 / SBUF / PWM / ADC)' : 'P1 GPIO · Timer0 · UART · PWM · ADC'}
        </text>
      </g>
    </svg>
  );
};
