import { COMPARISON_TASK } from './architectureModel';
import type { McuArch } from './types';

export interface McuProgramPreset {
  id: string;
  arch: McuArch;
  name: string;
  description: string;
  pinGuide: string;
  source: string;
}

export const RV32I_PROGRAMS: McuProgramPreset[] = [
  {
    id: 'rv32i_blink',
    arch: 'rv32i',
    name: 'Blink LED (P0)',
    description: 'Toggles GPIO P0 through a delay loop and prints beat markers to UART.',
    pinGuide: 'Wire VCC -> 5V, GND -> GND, P0 -> 330 Ω -> LED -> GND.',
    source: `; RV32I: Blink LED on P0 + UART heartbeat
; MMIO: GPIO_DIR=0x40000000, GPIO_OUT=0x40000004, UART_TX=0x40000030
        li      s0, GPIO_DIR
        li      t0, 0x01          ; P0 as output
        sw      t0, 0(s0)
        li      s1, GPIO_OUT
        li      s2, UART_TX
        li      t1, 0             ; LED state

loop:
        xori    t1, t1, 1         ; toggle bit 0
        sw      t1, 0(s1)         ; update P0
        addi    t3, t1, 48        ; ASCII '0' or '1'
        sw      t3, 0(s2)         ; send to UART
        li      t3, 10            ; '\\n'
        sw      t3, 0(s2)

        li      t2, 180           ; delay counter
delay:
        addi    t2, t2, -1
        bnez    t2, delay
        j       loop
`,
  },
  {
    id: 'rv32i_button',
    arch: 'rv32i',
    name: 'Push Button -> LED (P1 -> P0)',
    description: 'Reads digital push-button input on P1 and mirrors it to LED output on P0.',
    pinGuide: 'Wire P1 -> Push Button to VCC (+ 10 kΩ pull-down to GND), P0 -> 330 Ω -> LED -> GND.',
    source: `; RV32I: Read Push Button on P1, drive LED on P0
        li      s0, GPIO_DIR
        li      t0, 0x01          ; P0 = output, P1..P7 = input
        sw      t0, 0(s0)
        li      s1, GPIO_OUT
        li      s2, GPIO_IN

poll:
        lw      t0, 0(s2)         ; sample pin voltages
        andi    t0, t0, 0x02      ; test P1 (bit 1)
        beqz    t0, led_off
        li      t1, 1
        sw      t1, 0(s1)         ; P0 = HIGH
        j       poll
led_off:
        sw      zero, 0(s1)       ; P0 = LOW
        j       poll
`,
  },
  {
    id: 'rv32i_pwm_fade',
    arch: 'rv32i',
    name: 'PWM LED Fade (P2 / PWM0)',
    description: 'Smoothly ramps PWM0 duty cycle (0..255) on pin P2 up and down.',
    pinGuide: 'Wire P2 -> 330 Ω -> LED -> GND (optional: probe P2 on Scope CH1).',
    source: `; RV32I: Hardware PWM0 Fade on P2
        li      s0, PWM_EN
        li      t0, 0x01          ; enable PWM0 on P2
        sw      t0, 0(s0)
        li      s1, PWM0_DUTY
        li      t1, 0             ; duty = 0
        li      t2, 8             ; step = +8

fade_loop:
        sw      t1, 0(s1)         ; update duty (0..255)
        add     t1, t1, t2
        li      t3, 248
        blt     t1, t3, chk_low
        li      t2, -8            ; reverse downward
        j       wait_tick
chk_low:
        bgt     t1, zero, wait_tick
        li      t1, 0
        li      t2, 8             ; reverse upward

wait_tick:
        li      t4, 150
dly:
        addi    t4, t4, -1
        bnez    t4, dly
        j       fade_loop
`,
  },
  {
    id: 'rv32i_adc_pwm',
    arch: 'rv32i',
    name: 'ADC Potentiometer -> PWM (A0 -> P2)',
    description: 'Samples analog voltage on ADC0 (10-bit) and sets PWM0 brightness on P2.',
    pinGuide: 'Wire Potentiometer wiper -> ADC0 (A end to VCC, B end to GND), P2 -> 330 Ω -> LED -> GND.',
    source: `; RV32I: Potentiometer on ADC0 controls PWM0 brightness on P2
        li      s0, PWM_EN
        li      t0, 0x01          ; enable PWM0 on P2
        sw      t0, 0(s0)
        li      s1, ADC_CH0
        li      s2, PWM0_DUTY

loop:
        lw      t0, 0(s1)         ; read 10-bit ADC (0..1023)
        srli    t0, t0, 2         ; scale to 8-bit duty (0..255)
        sw      t0, 0(s2)         ; drive PWM0 on P2
        j       loop
`,
  },
  {
    id: 'rv32i_compare_sum_gpio',
    arch: 'rv32i',
    name: 'Compare: Sum 1..10 + GPIO Loop',
    description: 'Stage 5 benchmark task: sums 1..10 into RAM[0x20000000], toggles P0 six times, and halts via EBREAK.',
    pinGuide: 'Wire VCC -> 5V, GND -> GND, P0 -> 330 Ω -> LED -> GND.',
    source: COMPARISON_TASK.rv32iSource,
  },
];

export const MCS51_PROGRAMS: McuProgramPreset[] = [
  {
    id: 'mcs51_blink',
    arch: 'mcs51',
    name: 'Blink LED (P1.0)',
    description: 'Toggles P1.0 via CPL instruction with delay loop and UART pulse.',
    pinGuide: 'Wire VCC -> 5V, GND -> GND, P0 (P1.0) -> 330 Ω -> LED -> GND.',
    source: `; 8051: Blink LED on P1.0 + UART output
        ORG 0000H
        MOV P1DIR, #01H      ; P1.0 output
        CLR P1.0

LOOP:
        CPL P1.0             ; Toggle P1.0
        MOV A, #'*'
        MOV SBUF, A          ; Emit '*' to UART
        MOV R2, #80
DLY1:   MOV R1, #12
DLY2:   DJNZ R1, DLY2
        DJNZ R2, DLY1
        SJMP LOOP
        END
`,
  },
  {
    id: 'mcs51_button',
    arch: 'mcs51',
    name: 'Push Button -> LED (P1.1 -> P1.0)',
    description: 'Uses 8051 bit test (JB P1.1) to control LED on P1.0.',
    pinGuide: 'Wire P1 (P1.1) -> Push Button to VCC (+ 10 kΩ to GND), P0 (P1.0) -> 330 Ω -> LED -> GND.',
    source: `; 8051: Read Push Button on P1.1, control LED on P1.0
        ORG 0000H
        MOV P1DIR, #01H      ; P1.0 output, P1.1..P1.7 input

POLL:
        JB P1.1, BTN_HIGH    ; Branch if P1.1 == 1
        CLR P1.0             ; LED off
        SJMP POLL
BTN_HIGH:
        SETB P1.0            ; LED on
        SJMP POLL
        END
`,
  },
  {
    id: 'mcs51_pwm_fade',
    arch: 'mcs51',
    name: 'PWM LED Fade (P1.2 / PWM0)',
    description: 'Hardware PWM0 ramps up and down smoothly on P1.2 (pin P2).',
    pinGuide: 'Wire P2 (P1.2/PWM0) -> 330 Ω -> LED -> GND.',
    source: `; 8051: Hardware PWM0 Fade on P1.2 (pin P2)
        ORG 0000H
        MOV PWMCON, #01H     ; Enable PWM0 on P2
        MOV A, #00H

FADE_UP:
        MOV PWM0, A
        MOV R2, #25
W1:     DJNZ R2, W1
        ADD A, #08H
        JNC FADE_UP
        MOV A, #0F8H

FADE_DN:
        MOV PWM0, A
        MOV R2, #25
W2:     DJNZ R2, W2
        CLR C
        SUBB A, #08H
        JNC FADE_DN
        MOV A, #00H
        SJMP FADE_UP
        END
`,
  },
  {
    id: 'mcs51_adc_pwm',
    arch: 'mcs51',
    name: 'ADC Potentiometer -> PWM (A0 -> P2)',
    description: 'Reads ADCH (left-justified ADC0) and updates PWM0 duty on pin P2.',
    pinGuide: 'Wire Potentiometer wiper -> ADC0 (ends to VCC & GND), P2 (PWM0) -> 330 Ω -> LED -> GND.',
    source: `; 8051: Potentiometer on ADC0 controls PWM0 duty on pin P2
        ORG 0000H
        MOV PWMCON, #01H     ; Enable PWM0 on P2
        MOV ADCCON, #00H     ; Select ADC channel 0

LOOP:
        MOV A, ADCH          ; 8-bit scaled ADC0 (0..255)
        MOV PWM0, A          ; Set PWM0 duty cycle
        SJMP LOOP
        END
`,
  },
  {
    id: 'mcs51_compare_sum_gpio',
    arch: 'mcs51',
    name: 'Compare: Sum 1..10 + GPIO Loop',
    description: 'Stage 5 benchmark task: sums 1..10 into IRAM 0x30, toggles P1.0 six times, and enters IDL sleep.',
    pinGuide: 'Wire VCC -> 5V, GND -> GND, P0 (P1.0) -> 330 Ω -> LED -> GND.',
    source: COMPARISON_TASK.mcs51Source,
  },
];

export function getPresetsForArch(arch: McuArch): McuProgramPreset[] {
  return arch === 'rv32i' ? RV32I_PROGRAMS : MCS51_PROGRAMS;
}

export function getDefaultProgramForArch(arch: McuArch): string {
  return (arch === 'rv32i' ? RV32I_PROGRAMS[0] : MCS51_PROGRAMS[0]).source;
}

export interface ReferenceSection {
  title: string;
  rows: { col1: string; col2: string; col3: string }[];
}

export const RV32I_REFERENCE: ReferenceSection[] = [
  {
    title: 'Instruction Set (RV32I Subset)',
    rows: [
      { col1: 'Arithmetic / Logic', col2: 'ADD, SUB, AND, OR, XOR, SLL, SRL, SRA, SLT, SLTU', col3: 'rd, rs1, rs2' },
      { col1: 'Immediate ALU', col2: 'ADDI, ANDI, ORI, XORI, SLLI, SRLI, SRAI, SLTI, SLTIU', col3: 'rd, rs1, imm12' },
      { col1: 'Loads / Stores', col2: 'LW, LH, LHU, LB, LBU, SW, SH, SB', col3: 'rd/rs2, off(rs1)' },
      { col1: 'Branches & Jumps', col2: 'BEQ, BNE, BLT, BGE, BLTU, BGEU, JAL, JALR', col3: 'PC-relative / reg' },
      { col1: 'Upper & System', col2: 'LUI, AUIPC, WFI (sleep), MRET, ECALL, EBREAK', col3: 'Sleep wakes on IRQ' },
      { col1: 'Pseudo-ops', col2: 'LI, LA, MV, NOT, NEG, NOP, J, JR, RET, CALL, BEQZ, BNEZ, BGT, BLE', col3: '2-word LI if >12-bit' },
    ],
  },
  {
    title: 'Memory & MMIO Peripheral Map',
    rows: [
      { col1: '0x00000000 – 0x00000FFF', col2: '4 KB Code Flash / ROM', col3: 'Read-only instructions & .word/.asciz' },
      { col1: '0x20000000 – 0x200003FF', col2: '1 KB SRAM (sp init 0x20000400)', col3: 'Read/Write byte, half, word' },
      { col1: '0x40000000 GPIO_DIR', col2: 'Bits [7:0] = Pin P0..P7 direction', col3: '1 = output (~100 Ω), 0 = Hi-Z input' },
      { col1: '0x40000004 GPIO_OUT', col2: 'Bits [7:0] = Pin P0..P7 output latch', col3: 'Drives VCC or GND when DIR=1' },
      { col1: '0x40000008 GPIO_IN', col2: 'Bits [7:0] = Sampled pin logic level', col3: 'Real node voltage threshold' },
      { col1: '0x40000010 PWM_EN', col2: 'Bit 0 = PWM0 (P2), Bit 1 = PWM1 (P3)', col3: 'Overrides GPIO on P2 / P3' },
      { col1: '0x40000014 / 0x18', col2: 'PWM0_DUTY / PWM1_DUTY (0..255)', col3: '256-step hardware PWM duty' },
      { col1: '0x40000028 / 0x2C', col2: 'ADC_CH0 (A0) / ADC_CH1 (A1)', col3: '10-bit 0..1023 scaled to VCC' },
      { col1: '0x40000030 / 34 / 38', col2: 'UART_TX / UART_RX / UART_STAT', col3: 'Bit0 TX rdy, Bit1 RX avail' },
      { col1: '0x40000040 / 44 / 48', col2: 'TMR_CTRL / TMR_CNT / TMR_CMP', col3: 'Bit0 run, Bit1 IRQ en, Bit2 flag' },
      { col1: '0x40000050 / 54 / 58', col2: 'IRQ_EN / IRQ_PEND / IRQ_VEC', col3: 'Bit0 Timer IRQ, Bit1 INT0 (P4)' },
    ],
  },
];

export const MCS51_REFERENCE: ReferenceSection[] = [
  {
    title: 'Instruction Set (8051 CISC Subset)',
    rows: [
      { col1: 'Data Transfer', col2: 'MOV, MOVC @A+DPTR/@A+PC, PUSH, POP, XCH', col3: 'Reg, Direct, @Ri, #Imm' },
      { col1: 'Arithmetic', col2: 'ADD, ADDC, SUBB, INC, DEC, MUL AB, DIV AB, DA A', col3: 'Updates PSW (CY, AC, OV, P)' },
      { col1: 'Logic & Rotate', col2: 'ANL, ORL, XRL, CLR, CPL, SETB, RL, RLC, RR, RRC, SWAP', col3: 'Byte and single-bit ops' },
      { col1: 'Branches & Loops', col2: 'SJMP, LJMP, AJMP, LCALL, ACALL, RET, RETI, JZ, JNZ, JC, JNC, JB, JNB, JBC, CJNE, DJNZ', col3: 'Zero-overhead loop counters' },
      { col1: 'Sleep Mode', col2: 'ORL PCON, #01H (sets IDL bit)', col3: 'Wakes on Timer0 / INT0 / UART' },
    ],
  },
  {
    title: 'Special Function Registers (SFRs) & Pins',
    rows: [
      { col1: '0x90 P1 (P1.0..P1.7)', col2: 'Physical pins P0..P7 (bit-addressable)', col3: 'Read samples pin, write sets latch' },
      { col1: '0x91 P1DIR / 0x92 P1IN', col2: 'Pin direction (1=out) / raw input', col3: 'SETB/CLR P1.x auto-sets dir bit' },
      { col1: '0xA1 PWMCON', col2: 'Bit0 = PWM0 (P2), Bit1 = PWM1 (P3)', col3: 'Hardware PWM override' },
      { col1: '0xA2 PWM0 / 0xA3 PWM1', col2: '8-bit PWM duty (0..255)', col3: 'Drives P2 (P1.2) / P3 (P1.3)' },
      { col1: '0xC5 ADCCON / C6 / C7', col2: 'ADC ch (bit0), ADCL [1:0], ADCH [9:2]', col3: 'ADCH = 0..255 scaled to VCC' },
      { col1: '0x98 SCON / 0x99 SBUF', col2: 'UART Control (RI/TI) & Data Buffer', col3: 'Writes emit to UART Console & TX' },
      { col1: '0x88 TCON / 0x89 TMOD', col2: 'Timer0 Control (TR0, TF0, IE0, IT0)', col3: 'TL0 (0x8A), TH0 (0x8C)' },
      { col1: '0xA8 IE / 0x87 PCON', col2: 'EA (bit7), ES (4), ET0 (1), EX0 (0)', col3: 'Vectors: INT0=0003H, T0=000BH' },
      { col1: '0xD0 PSW / E0 ACC / F0 B', col2: 'CY(7), AC(6), F0(5), RS1:0(4:3), OV(2), P(0)', col3: 'SP=0x81 (init 0x07), DPTR=DPH:L' },
    ],
  },
];
