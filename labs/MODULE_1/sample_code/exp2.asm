; EXPERIMENT 2: LED Blink with Button Control
; RV32I Assembly Code
;
; Purpose: When button is pressed, LED blinks automatically
;          When button is released, LED stops blinking
;
; Blink Pattern: 500ms ON + 500ms OFF = 1 Hz (1 blink per second)

; GPIO Addresses:
;   0x40000000 = GPIO_OUT (LED output)
;   0x40000010 = GPIO_IN  (button input)

; ============================================
; Clock Frequency: 1 MHz (default)
; Delay Calculation:
;   For 500ms delay at 1MHz clock:
;   500ms = 500,000 microseconds
;   Need to count 500,000 cycles
; ============================================

setup:
  j main_loop

; ============================================
; Main Loop - Blink LED When Button Pressed
; ============================================

main_loop:
  ; Read button input
  lw t1, 0x40000010      ; Load P1 (button) value

  ; Check if button is pressed
  beq t1, zero, led_off_forever

  ; Button IS pressed -> Blink pattern
blink_loop:
  ; Check if button still pressed
  lw t1, 0x40000010
  beq t1, zero, led_off_forever

  ; Turn LED ON
  li t0, 1
  sw t0, 0x40000000

  ; Wait 500ms
  jal delay_500ms

  ; Check if button still pressed
  lw t1, 0x40000010
  beq t1, zero, led_off_forever

  ; Turn LED OFF
  li t0, 0
  sw t0, 0x40000000

  ; Wait 500ms
  jal delay_500ms

  ; Loop back for next blink
  j blink_loop

led_off_forever:
  ; Turn LED OFF and wait for button press
  li t0, 0
  sw t0, 0x40000000

  ; Wait until button pressed again
wait_for_press:
  lw t1, 0x40000010
  beq t1, zero, wait_for_press

  ; Button pressed, go back to blink
  j main_loop

; ============================================
; Delay Function: 500ms at 1MHz
; ============================================
; Approximate delay loop:
; Inner loop: ~1 cycle per iteration
; Need ~500,000 iterations for 500ms

delay_500ms:
  li s0, 500000          ; Load loop counter (500,000)

delay_loop:
  addi s0, s0, -1        ; Decrement counter
  bne s0, zero, delay_loop  ; Loop if not zero

  jr ra                  ; Return from function

; ============================================
; Alternative: Faster Blink (250ms delay)
; ============================================
; delay_250ms:
;   li s0, 250000
;   j delay_loop (same as above)

; ============================================
; Instructions Used:
; ============================================
; jal   label   - Jump And Link (call function)
; jr    reg     - Jump Register (return from function)
; addi  t0, t0, offset - Add Immediate
; bne   t1, t2, label - Branch if Not Equal

; ============================================
; Testing:
; ============================================
; 1. Load this code into RV32I MCU
; 2. Close switch SW1
; 3. LED should blink: ON 500ms, OFF 500ms, repeat
; 4. Open switch SW1
; 5. LED should stop blinking (stay OFF)
; 6. Close switch again to restart

; ============================================
; Expected Measurements:
; ============================================
; Blink Frequency: 1 Hz
; Blink Period: 1 second
; ON Time: 500ms
; OFF Time: 500ms
; Duty Cycle: 50%
; Peak Current: ~10mA
; Average Current: ~5mA (50% of peak)

; ============================================
; Troubleshooting:
; ============================================
; - If LED doesn't blink: Check button is pressed
; - If blink too fast: Increase delay counter
; - If blink too slow: Decrease delay counter
; - Use oscilloscope to measure actual frequency
