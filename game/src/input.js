// Keyboard and mouse input. Steering is analogue-ish (keys ramp), drift and
// item are buttons, and the title/results screens take mouse clicks through
// the same module so main.js never touches raw DOM events.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.steerRamp = 0;
    this.itemQueued = false;
    this.clicks = [];
    this.mouseSteer = 0;
    this.mouseDown = false;
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
      if (event.code === 'Space' && !event.repeat) this.itemQueued = true;
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      this.clicks.push({ x, y });
      this.mouseDown = true;
      this.mouseSteer = x < 0.42 ? -1 : x > 0.58 ? 1 : 0;
    });
    window.addEventListener('pointerup', () => {
      this.mouseDown = false;
      this.mouseSteer = 0;
    });
  }

  down(...codes) { return codes.some((code) => this.keys.has(code)); }

  /** One fixed-step sample for the simulation. Consumes the item edge. */
  sample(dt) {
    const left = this.down('ArrowLeft', 'KeyA');
    const right = this.down('ArrowRight', 'KeyD');
    let target = (right ? 1 : 0) - (left ? 1 : 0);
    if (target === 0 && this.mouseDown) target = this.mouseSteer;
    const rate = target === 0 ? 9 : 7;
    this.steerRamp += Math.max(-rate * dt, Math.min(rate * dt, target - this.steerRamp));
    const useItem = this.itemQueued;
    this.itemQueued = false;
    return {
      steer: this.steerRamp,
      accel: this.down('ArrowUp', 'KeyW'),
      brake: this.down('ArrowDown', 'KeyS'),
      drift: this.down('ShiftLeft', 'ShiftRight', 'KeyC', 'KeyK'),
      useItem,
    };
  }

  takeClicks() {
    const clicks = this.clicks;
    this.clicks = [];
    return clicks;
  }
}
