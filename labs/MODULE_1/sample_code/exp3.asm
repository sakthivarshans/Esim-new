; EXPERIMENT 3: Motor Speed Control with PWM
; RV32I Assembly Code
;
; Purpose: Read potentiometer (ADC) and control motor speed (PWM)
;          Turning pot changes motor speed from 0-100%
;
; Concept: Adjust duty cycle of GPIO output to change average power
;          Higher duty cycle = higher speed
;
; GPIO/ADC Addresses:
;   0x40000000 = GPIO_OUT (motor control PWM)
;   0x40000020 = ADC_INPUT (potentiometer value, 0-1023)

; ============================================
; Setup
; ============================================

setup:
  j main_loop

; ============================================
; Main Loop - PWM Motor Control
; ============================================

main_loop:
  ; Read ADC (potentiometer value)
  lw a0, 0x40000020      ; Load ADC value (0-1023) into a0

  ; Calculate duty cycle:
  ; duty_ms = (adc_value / 1023) * 100ms
  ; Simplified: duty_ms = (adc_value * 100) / 1024

  li a1, 100             ; ON time in clock cycles (represents ms)
  mul t0, a0, a1         ; t0 = adc_value * 100
  li a1, 1024
  div t0, t0, a1         ; t0 = (adc_value * 100) / 1024

  ; t0 now contains duty cycle value (0-100)
  ; This represents 0-100% of 100ms period

  ; Generate PWM pulse
  ; Step 1: Turn motor ON
  li t1, 1
  sw t1, 0x40000000      ; GPIO = HIGH (motor starts)

  ; Step 2: Wait for ON time
  ; Use t0 as counter for how long to stay ON
  jal delay_by_value     ; Delay for t0 cycles

  ; Step 3: Turn motor OFF
  li t1, 0
  sw t1, 0x40000000      ; GPIO = LOW (motor off)

  ; Step 4: Wait for OFF time
  ; OFF time = 100 - ON time
  li a1, 100
  sub t0, a1, t0         ; t0 = 100 - t0 (OFF time)
  jal delay_by_value     ; Delay for OFF time

  ; Loop back for next PWM pulse
  j main_loop

; ============================================
; Variable Delay Function
; Input: t0 = delay amount
; Returns: after delay
; ============================================

delay_by_value:
  ; Simple delay loop: t0 iterations
  ; Each iteration ≈ 1 µs (at 1MHz)

delay_loop:
  addi t0, t0, -1        ; Decrement delay counter
  bne t0, zero, delay_loop

  jr ra                  ; Return from function

; ============================================
; Simplified PWM (Without Multiplication)
; ============================================
; Alternative approach if multiplication is too complex:
;
; Use lookup table or direct scaling:
; ADC 0-100   -> duty 0%
; ADC 101-250 -> duty 25%
; ADC 251-500 -> duty 50%
; ADC 501-750 -> duty 75%
; ADC 751-1023 -> duty 100%

; ============================================
; How This Works:
; ============================================
; 1. Read ADC value (0-1023 from potentiometer)
; 2. Calculate duty cycle from ADC value
; 3. Turn motor ON for duty_cycle milliseconds
; 4. Turn motor OFF for (100 - duty_cycle) milliseconds
; 5. Repeat at 10Hz frequency (100ms period)
;
; Result: Average power = Peak Power * Duty Cycle
;         Motor speed = proportional to duty cycle

; ============================================
; Testing:
; ============================================
; 1. Load code into RV32I MCU
; 2. Connect potentiometer to ADC0
; 3. Run simulation
; 4. Adjust potentiometer:
;    - Min (0Ω): Motor OFF (0% duty)
;    - 25%: Motor slow (25% duty)
;    - 50%: Motor medium (50% duty)
;    - 100%: Motor full speed (100% duty)
; 5. Observe motor speed change smoothly

; ============================================
; Expected Measurements:
; ============================================
; At Potentiometer 0%:
;   - ADC value = 0
;   - Duty cycle = 0%
;   - Motor speed = 0%
;
; At Potentiometer 50%:
;   - ADC value ≈ 512
;   - Duty cycle ≈ 50%
;   - Motor speed ≈ 50%
;   - Average power = 50% of max
;
; At Potentiometer 100%:
;   - ADC value = 1023
;   - Duty cycle = 100%
;   - Motor speed = 100% (full speed)

; ============================================
; PWM Frequency:
; ============================================
; Current: 10Hz (100ms period)
; Characteristics:
;   - User can see LED/motor flickering
;   - Good for demonstration
;
; For smoother control (not visible flicker):
;   - Use 1kHz (1ms period)
;   - Use 10kHz (100µs period)
;
; Note: Faster PWM uses more CPU time for switching

; ============================================
; Real-World Applications:
; ============================================
; - Motor speed control in fans
; - LED brightness control
; - Heater temperature control
; - Power supply regulation
; - Audio amplifiers (D-class)

; ============================================
; Registers Used:
; ============================================
; a0 - ADC value (0-1023)
; a1 - Temporary: constants
; t0 - Duty cycle / delay counter
; t1 - Temporary: GPIO output value
; s0 - Temporary: loop counter (if used)

; ============================================
; Troubleshooting:
; ============================================
; - Motor doesn't respond: Check ADC connected
; - Speed doesn't change: Check ADC value reading
; - Speed maxed out: Verify multiplication is correct
; - Visible flicker: Increase PWM frequency
