; EXPERIMENT 1: Button Controls LED (ON/OFF)
; RV32I Assembly Code
;
; Purpose: When button (P1) is pressed, LED (P0) turns ON
;          When button is released, LED turns OFF
;
; GPIO Addresses (Memory-mapped):
;   0x40000000 = GPIO_OUT (write LED output)
;   0x40000010 = GPIO_IN  (read button input)
;
; Note: In the VoltBench simulator, the switch SW1 provides
;       the button input. The circuit directly controls the LED.

; ============================================
; Setup
; ============================================

setup:
  ; Configure GPIO
  ; P0 as output (for LED)
  ; P1 as input (for button)

  ; In a real system, we would configure GPIO modes here
  ; For this simulation, they are already configured

  ; Start main loop
  j main_loop

; ============================================
; Main Loop - Read Button, Control LED
; ============================================

main_loop:
  ; Read button input from P1
  lw t1, 0x40000010      ; Load P1 (button) value into t1

  ; Check if button is pressed
  beq t1, zero, button_not_pressed

  ; Button IS pressed -> Turn LED ON
  li t0, 1                ; Load 1 (HIGH) into t0
  sw t0, 0x40000000      ; Store 1 to P0 (LED ON)
  j main_loop             ; Loop back

button_not_pressed:
  ; Button NOT pressed -> Turn LED OFF
  li t0, 0                ; Load 0 (LOW) into t0
  sw t0, 0x40000000      ; Store 0 to P0 (LED OFF)
  j main_loop             ; Loop back

; ============================================
; Instructions Used:
; ============================================
; lw    t1, addr   - Load Word: read value from memory
; sw    t0, addr   - Store Word: write value to memory
; li    t0, value  - Load Immediate: load constant into register
; beq   t1, t2, label - Branch if Equal: jump if t1 == t2
; j     label      - Jump: unconditional jump

; ============================================
; Registers Used:
; ============================================
; t0 - Temporary: LED output value (0 or 1)
; t1 - Temporary: Button input value (0 or 1)

; ============================================
; How This Works:
; ============================================
; 1. Loop continuously (main_loop)
; 2. Read button value from GPIO P1
; 3. If button == 0: LED output = 0 (OFF)
; 4. If button == 1: LED output = 1 (ON)
; 5. Repeat forever

; ============================================
; Testing:
; ============================================
; 1. Load this code into RV32I MCU
; 2. Toggle switch SW1 in circuit
; 3. LED should turn ON when SW1 is CLOSED
; 4. LED should turn OFF when SW1 is OPEN
; 5. Response should be < 1ms (instant to human eye)

; ============================================
; Expected Measurements:
; ============================================
; When button pressed (SW1 CLOSED):
;   - P0 voltage = 5V (HIGH)
;   - LED current = ~10mA
;   - LED brightness = ON (red glow)
;
; When button released (SW1 OPEN):
;   - P0 voltage = 0V (LOW)
;   - LED current = 0mA
;   - LED brightness = OFF (no glow)
