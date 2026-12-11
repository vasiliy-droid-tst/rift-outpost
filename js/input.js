// Rift Outpost — keyboard/mouse and touch input, turned into a movement command each frame.
// The command format is what will be sent over the network in multiplayer.
export const isTouchDevice = () =>
  matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.yaw = Math.PI; this.pitch = 0;
    this.sensitivity = parseFloat(localStorage.getItem('rift.sens') || '0.0022');
    this.invertY = localStorage.getItem('rift.invert') === '1';
    this.fullscreen = localStorage.getItem('rift.fullscreen') !== '0';   // computers: play full screen
    this.fireHeld = false; this.firePressed = false;
    this.jumpPressed = false;
    this.crouchToggle = false;
    this.locked = false;
    this.touchSens = parseFloat(localStorage.getItem('rift.touchSens') || '0.006');
    // touch state
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0, sprint: false };
    this.lookIds = new Map();          // pointerId -> last {x, y}
    this.touchFire = false; this.touchLean = 0; this.touchJump = false;

    addEventListener('keydown', e => {
      // Ctrl is a game key (crouch), so while playing its browser shortcuts are switched off:
      // otherwise Ctrl+S opens a save dialog, Ctrl+D a bookmark, and so on. The browser never
      // lets a page stop Ctrl+W, Ctrl+T or Ctrl+N this way; main.js handles those (full screen
      // with the keyboard locked, and a warning before the tab closes).
      if (['Space', 'ControlLeft', 'ControlRight', 'KeyQ', 'KeyE'].includes(e.code) || (e.ctrlKey && this.locked)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jumpPressed = true;
      if (e.code === 'KeyX') this.crouchToggle = !this.crouchToggle;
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

  /**
   * On-screen controls: left half = joystick, right half = drag to look,
   * buttons for fire (also drags to aim), jump, crouch toggle and lean.
   */
  attachTouch(ui) {
    const STICK_R = 55;
    const stopAll = e => { e.preventDefault(); e.stopPropagation(); };
    const look = (id, x, y) => {
      const prev = this.lookIds.get(id);
      if (prev) {
        this.yaw -= (x - prev.x) * this.touchSens;
        this.pitch -= (y - prev.y) * this.touchSens * (this.invertY ? -1 : 1);
        this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
      }
      this.lookIds.set(id, { x, y });
    };

    // joystick: appears wherever the left thumb lands
    ui.stickZone.addEventListener('pointerdown', e => {
      stopAll(e);
      if (this.stick.id !== null) return;
      ui.stickZone.setPointerCapture(e.pointerId);
      Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      ui.stickBase.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      ui.stickBase.classList.add('on');
      ui.stickKnob.style.transform = 'translate(-50%, -50%)';
    });
    ui.stickZone.addEventListener('pointermove', e => {
      if (e.pointerId !== this.stick.id) return;
      stopAll(e);
      let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
      const d = Math.hypot(dx, dy);
      this.stick.sprint = d > STICK_R * 1.3 && -dy > Math.abs(dx);
      if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
      this.stick.x = dx / STICK_R; this.stick.y = dy / STICK_R;
      ui.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      ui.stickBase.classList.toggle('sprint', this.stick.sprint);
    });
    const stickEnd = e => {
      if (e.pointerId !== this.stick.id) return;
      Object.assign(this.stick, { id: null, x: 0, y: 0, sprint: false });
      ui.stickBase.classList.remove('on', 'sprint');
    };
    ui.stickZone.addEventListener('pointerup', stickEnd);
    ui.stickZone.addEventListener('pointercancel', stickEnd);

    // look: drag anywhere on the right half
    ui.lookZone.addEventListener('pointerdown', e => { stopAll(e); ui.lookZone.setPointerCapture(e.pointerId); look(e.pointerId, e.clientX, e.clientY); });
    ui.lookZone.addEventListener('pointermove', e => { if (this.lookIds.has(e.pointerId)) { stopAll(e); look(e.pointerId, e.clientX, e.clientY); } });
    const lookEnd = e => this.lookIds.delete(e.pointerId);
    ui.lookZone.addEventListener('pointerup', lookEnd);
    ui.lookZone.addEventListener('pointercancel', lookEnd);

    // buttons
    const hold = (el, down, up, aims) => {
      el.addEventListener('pointerdown', e => {
        stopAll(e); el.setPointerCapture(e.pointerId); el.classList.add('down'); down();
        if (aims) look(e.pointerId, e.clientX, e.clientY);
      });
      el.addEventListener('pointermove', e => { if (aims && this.lookIds.has(e.pointerId)) { stopAll(e); look(e.pointerId, e.clientX, e.clientY); } });
      const end = e => { el.classList.remove('down'); up?.(); this.lookIds.delete(e.pointerId); };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    };
    hold(ui.fire, () => { this.touchFire = true; this.firePressed = true; }, () => { this.touchFire = false; }, true);
    hold(ui.jump, () => { this.jumpPressed = true; this.touchJump = true; }, () => { this.touchJump = false; });
    hold(ui.crouch, () => { this.crouchToggle = !this.crouchToggle; ui.crouch.classList.toggle('active', this.crouchToggle); });
    hold(ui.leanL, () => { this.touchLean = -1; }, () => { if (this.touchLean < 0) this.touchLean = 0; });
    hold(ui.leanR, () => { this.touchLean = 1; }, () => { if (this.touchLean > 0) this.touchLean = 0; });
    this.touchUI = ui;
  }

  resetTouch() {
    Object.assign(this.stick, { id: null, x: 0, y: 0, sprint: false });
    this.lookIds.clear(); this.touchFire = false; this.touchLean = 0; this.touchJump = false;
    if (this.touchUI) {
      this.touchUI.stickBase.classList.remove('on', 'sprint');
      this.touchUI.crouch.classList.toggle('active', this.crouchToggle);
    }
  }

  setTouchSensitivity(v) { this.touchSens = v; localStorage.setItem('rift.touchSens', String(v)); }

  setSensitivity(v) { this.sensitivity = v; localStorage.setItem('rift.sens', String(v)); }
  setInvert(v) { this.invertY = v; localStorage.setItem('rift.invert', v ? '1' : '0'); }
  setFullscreen(v) { this.fullscreen = v; localStorage.setItem('rift.fullscreen', v ? '1' : '0'); }

  /** Build this frame's command and clear one-shot presses. */
  command() {
    const k = c => this.keys.has(c);
    const cmd = {
      forward: clamp1((k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) - this.stick.y),
      strafe: clamp1((k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + this.stick.x),
      yaw: this.yaw, pitch: this.pitch,
      jump: this.jumpPressed,
      swimUp: k('Space') || this.touchJump,          // held: rise while swimming
      crouch: this.crouchToggle || k('KeyC') || k('ControlLeft') || k('ControlRight'),
      sprint: k('ShiftLeft') || k('ShiftRight') || this.stick.sprint,
      lean: clamp1((k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0) + this.touchLean),
      fire: this.fireHeld || this.touchFire, firePressed: this.firePressed,
    };
    this.jumpPressed = false; this.firePressed = false;
    // holding C or Ctrl cancels an X toggle so the two never fight
    if (k('KeyC') || k('ControlLeft') || k('ControlRight')) this.crouchToggle = false;
    return cmd;
  }
}

const clamp1 = v => Math.max(-1, Math.min(1, v));
