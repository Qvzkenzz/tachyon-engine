// Keys, mouse, touch, pen and gamepads behind one simple interface.
const NAMES = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Space: 'space',
  Enter: 'enter',
  NumpadEnter: 'enter',
  Escape: 'escape',
  Tab: 'tab',
  Backspace: 'backspace',
  ShiftLeft: 'shift',
  ShiftRight: 'shift',
  ControlLeft: 'ctrl',
  ControlRight: 'ctrl',
  AltLeft: 'alt',
  AltRight: 'alt',
};
const PAD = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'padup', 'paddown', 'padleft', 'padright'],
  keyName = e => NAMES[e.code] || (/^(Key|Digit)/.test(e.code) ? e.code.slice(-1).toLowerCase() : e.key?.toLowerCase());
export class Input {
  constructor(app) {
    this.app = app;
    this.held = new Set();
    this.now = new Set();
    this.up_ = new Set();
    this.pointer = { x: 0, y: 0, down: false, dx: 0, dy: 0, type: 'mouse' };
    this.touches = new Map();
    this.wheel = 0;
    this.pinch = 0;
    this.calls = {};
    this.tappable = false;
    this.sticks = {};
    this.pad = null;
    this.padHeld = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.actions = {
      jump: ['space', 'pad a'],
      fire: ['click', 'pad rt', 'pad x'],
      use: ['e', 'enter', 'pad b'],
      run: ['shift', 'pad lb'],
      pause: ['escape', 'pad start'],
    };
    const c = app.canvas,
      on = (t, n, f, o) => {
        t.addEventListener(n, f, o);
        this.off.push(() => t.removeEventListener(n, f, o));
      };
    this.off = [];
    c.style.touchAction = app.opt.scroll ? 'pan-y' : 'none';
    c.style.userSelect = c.style.webkitUserSelect = 'none';
    if (!c.hasAttribute('tabindex')) c.tabIndex = 0;
    c.style.outline = 'none';
    on(window, 'gamepadconnected', () => {
      this.hasPad = true;
    });
    on(window, 'keydown', e => {
      if (/^(input|textarea|select)$/i.test(e.target?.tagName) || e.target?.isContentEditable) return;
      const k = keyName(e);
      if (!this.held.has(k)) {
        this.held.add(k);
        this.now.add(k);
        this.app.wake();
        this.calls.key?.forEach(f => f(k, e));
      }
      if (/^(space|up|down|left|right|tab)$/.test(k) && !app.opt.scroll) e.preventDefault();
    });
    on(window, 'keyup', e => {
      const k = keyName(e);
      this.held.delete(k);
      this.up_.add(k);
      this.app.wake();
    });
    on(window, 'blur', () => {
      this.held.clear();
      this.pointer.down = false;
      this.touches.clear();
    });
    const P = this.pointer,
      spot = e => {
        const r = c.getBoundingClientRect();
        return [(e.clientX - r.left) * (app.width / (r.width || 1)), (e.clientY - r.top) * (app.height / (r.height || 1))];
      };
    on(c, 'pointerdown', e => {
      const [x, y] = spot(e);
      this.touches.set(e.pointerId, { x, y, sx: x, sy: y, t: performance.now() });
      try {
        c.setPointerCapture(e.pointerId);
      } catch {}
      if (this.touches.size > 1) {
        this.gap = this.span();
        return;
      }
      P.x = x;
      P.y = y;
      P.down = true;
      P.type = e.pointerType;
      P.button = e.button;
      const b = ['click', 'middleclick', 'rightclick'][e.button] || 'click';
      this.held.add(b);
      this.now.add(b);
      app.wake();
      app.sound.unlock();
      this.hot = this.tappable ? app.pick(x, y) : null;
      this.hot?.thing.fire('press', this.hot);
      this.emit('down', { x, y, hit: this.hot });
      if (document.activeElement !== c) c.focus({ preventScroll: true });
    });
    on(c, 'pointermove', e => {
      const [x, y] = spot(e),
        t = this.touches.get(e.pointerId);
      app.wake();
      if (document.pointerLockElement === c) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
        return;
      }
      if (t) {
        const dx = x - t.x,
          dy = y - t.y;
        t.x = x;
        t.y = y;
        if (this.touches.size > 1) {
          const s = this.span();
          this.pinch += (s - this.gap) / Math.max(this.gap, 1);
          this.gap = s;
          return;
        }
        P.dx += dx;
        P.dy += dy;
        if (!this.hot?.thing.events?.drag) {
          this.lookX += dx;
          this.lookY += dy;
        } else this.hot.thing.fire('drag', dx, dy, { x, y });
      }
      P.x = x;
      P.y = y;
      this.moved = true;
      this.emit('move', { x, y, down: P.down });
    });
    const end = e => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      this.touches.delete(e.pointerId);
      if (this.touches.size) return;
      P.down = false;
      for (const b of ['click', 'middleclick', 'rightclick']) if (this.held.delete(b)) this.up_.add(b);
      const h = this.hot;
      this.hot = null;
      h?.thing.fire('release', h);
      app.wake();
      if (e.type === 'pointerup' && Math.hypot(t.x - t.sx, t.y - t.sy) < 12 && performance.now() - t.t < 600) {
        h?.thing.fire('tap', h);
        this.emit('tap', { x: t.x, y: t.y, hit: h });
      }
      this.emit('up', { x: t.x, y: t.y });
    };
    on(c, 'pointerup', end);
    on(c, 'pointercancel', end);
    on(c, 'contextmenu', e => e.preventDefault());
    on(
      c,
      'wheel',
      e => {
        this.wheel += Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) / 100, 1);
        app.wake();
        if (this.calls.wheel || app.camera.zooms || this.grabWheel) e.preventDefault();
        this.emit('wheel', e.deltaY);
      },
      { passive: false },
    );
  }
  span() {
    const [a, b] = [...this.touches.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  on(name, f) {
    (this.calls[name] ||= []).push(f);
    return () => {
      this.calls[name] = this.calls[name].filter(x => x !== f);
    };
  } // tap, down, move, up, key, wheel
  emit(name, v) {
    this.calls[name]?.forEach(f => f(v));
  }
  map(actions) {
    for (const k in actions) this.actions[k] = [].concat(actions[k]);
    return this;
  }
  has(set, name) {
    const n = String(name).toLowerCase();
    if (set.has(n)) return true;
    const l = this.actions[n];
    return !!l && l.some(k => set.has(k.toLowerCase()));
  }
  down(name) {
    return this.has(this.held, name) || this.has(this.padHeld, name);
  } // is it held right now?
  pressed(name) {
    return this.has(this.now, name);
  }
  released(name) {
    return this.has(this.up_, name);
  } // did it happen this frame?
  // left stick, WASD, arrows or the on-screen stick: x right, y forward, never longer than 1
  get move() {
    let x =
        (this.down('d') || this.down('right') || this.down('pad padright') ? 1 : 0) -
        (this.down('a') || this.down('left') || this.down('pad padleft') ? 1 : 0),
      y =
        (this.down('w') || this.down('up') || this.down('pad padup') ? 1 : 0) -
        (this.down('s') || this.down('down') || this.down('pad paddown') ? 1 : 0);
    const s = this.sticks.left,
      g = this.pad;
    if (s) {
      x += s.x;
      y += s.y;
    }
    if (g) {
      const d = v => (Math.abs(v) < 0.15 ? 0 : v);
      x += d(g.axes[0] || 0);
      y -= d(g.axes[1] || 0);
    }
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }
  get look() {
    const s = this.sticks.right,
      g = this.pad,
      d = v => (Math.abs(v) < 0.15 ? 0 : v * 14);
    return {
      x: this.lookX + (s ? s.x * 14 : 0) + (g ? d(g.axes[2] || 0) : 0),
      y: this.lookY - (s ? s.y * 14 : 0) + (g ? d(g.axes[3] || 0) : 0),
    };
  } // how far the view was dragged this frame
  lock() {
    this.app.canvas.requestPointerLock?.()?.catch?.(() => {});
  }
  get touch() {
    return matchMedia('(pointer: coarse)').matches;
  }
  begin() {
    const pads = this.hasPad ? navigator.getGamepads() : [];
    this.pad = [...pads].find(p => p && p.connected) || null;
    if (this.pad) {
      this.pad.buttons.forEach((b, i) => {
        const n = 'pad ' + (PAD[i] || i),
          on = b.pressed || b.value > 0.5;
        if (on && !this.padHeld.has(n)) {
          this.padHeld.add(n);
          this.now.add(n);
        } else if (!on && this.padHeld.delete(n)) this.up_.add(n);
      });
    } else if (this.padHeld.size) this.padHeld.clear();
    if (this.moved && this.tappable && this.pointer.type === 'mouse' && !this.pointer.down) {
      const h = this.app.pick(this.pointer.x, this.pointer.y),
        t = h?.thing || null;
      if (t !== this.over) {
        this.over?.fire('out');
        this.over = t;
        t?.fire('over', h);
      }
      this.app.canvas.style.cursor = t?.events?.tap || t?.events?.press || t?.events?.drag ? 'pointer' : '';
    }
    this.moved = false;
  }
  end() {
    this.now.clear();
    this.up_.clear();
    this.pointer.dx = this.pointer.dy = 0;
    this.wheel = this.pinch = this.lookX = this.lookY = 0;
  }
  rumble(power = 0.5, ms = 120) {
    this.pad?.vibrationActuator
      ?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: power, weakMagnitude: power * 0.6 })
      .catch(() => {});
    if (this.touch)
      try {
        navigator.vibrate?.(ms * power);
      } catch {}
  }
  destroy() {
    this.off.forEach(f => f());
  }
}
