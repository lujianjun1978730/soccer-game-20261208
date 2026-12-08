// Keyboard input: held-key state plus one-shot press events the engine consumes.
'use strict';

const Input = {
  held: new Set(),
  pressed: new Set(),
  shootHeldAt: 0,

  init() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
      if (!this.held.has(k)) {
        this.pressed.add(k);
        if (k === ' ') this.shootHeldAt = performance.now();
      }
      this.held.add(k);
    });
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => { this.held.clear(); });
  },

  axis() {
    let x = 0, y = 0;
    if (this.held.has('a') || this.held.has('arrowleft')) x -= 1;
    if (this.held.has('d') || this.held.has('arrowright')) x += 1;
    if (this.held.has('w') || this.held.has('arrowup')) y -= 1;
    if (this.held.has('s') || this.held.has('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  },

  sprinting() { return this.held.has('shift'); },
  shootHeld() { return this.held.has(' '); },
  shootCharge() {
    if (!this.shootHeld()) return 0;
    return Math.min(1, (performance.now() - this.shootHeldAt) / 550);
  },
  wasPressed(k) { return this.pressed.has(k); },
  endFrame() { this.pressed.clear(); },
};
