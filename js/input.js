// Rift Outpost — keyboard and mouse input, turned into a movement command each frame.
// The command format is what will be sent over the network in multiplayer.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.yaw = Math.PI; this.pitch = 0;
    this.sensitivity = parseFloat(localStorage.getItem('rift.sens') || '0.0022');
    this.invertY = localStorage.getItem('rift.invert') === '1';
    this.fireHeld = false; this.firePressed = false;
    this.jumpPressed = false;
    this.crouchToggle = false;
    this.locked = false;

    addEventListener('keydown', e => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jumpPressed = true;
      if (e.code === 'KeyC') this.crouchToggle = !this.crouchToggle;
      if (['Space', 'ControlLeft', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fireHeld = false; });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.keys.clear(); this.fireHeld = false; }
      this.onLockChange?.(this.locked);
    });
    addEventListener('mousemove', e => {
      if (!this.locked) return;
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch -= e.movementY * this.sensitivity * (this.invertY ? -1 : 1);
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
    });
    canvas.addEventListener('mousedown', e => {
      if (!this.locked) return;
      if (e.button === 0) { this.fireHeld = true; this.firePressed = true; }
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.fireHeld = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  lock() { this.canvas.requestPointerLock?.(); }

  setSensitivity(v) { this.sensitivity = v; localStorage.setItem('rift.sens', String(v)); }
  setInvert(v) { this.invertY = v; localStorage.setItem('rift.invert', v ? '1' : '0'); }

  /** Build this frame's command and clear one-shot presses. */
  command() {
    const k = c => this.keys.has(c);
    const cmd = {
      forward: (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0),
      strafe: (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0),
      yaw: this.yaw, pitch: this.pitch,
      jump: this.jumpPressed,
      crouch: this.crouchToggle || k('ControlLeft') || k('ControlRight'),
      sprint: k('ShiftLeft') || k('ShiftRight'),
      lean: (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0),
      fire: this.fireHeld, firePressed: this.firePressed,
    };
    this.jumpPressed = false; this.firePressed = false;
    // holding Ctrl cancels a C toggle so the two never fight
    if (k('ControlLeft') || k('ControlRight')) this.crouchToggle = false;
    return cmd;
  }
}
