// Buttons, text, bars, sliders and touch controls. Real HTML on top of the picture, so it is crisp, scrolls, and works with screen readers.
const CSS = `.ty-ui{position:absolute;inset:0;pointer-events:none;overflow:hidden;font:600 17px/1.3 var(--ty-font,system-ui,sans-serif);color:var(--ty-ink,#fff);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.ty-ui *{box-sizing:border-box}.ty-s{position:absolute;display:flex;flex-direction:column;gap:10px;max-width:calc(100% - 24px);padding:max(12px,env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) max(12px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}
.ty-t{white-space:pre-wrap;text-shadow:0 1px 2px rgba(0,0,0,.45),0 0 10px rgba(0,0,0,.25)}
.ty-ui button.ty-b{pointer-events:auto;font:inherit;color:var(--ty-on,#fff);background:var(--ty-main,#2f6df6);border:0;border-radius:var(--ty-round,14px);min-height:48px;padding:10px 22px;cursor:pointer;box-shadow:0 2px 0 rgba(0,0,0,.25),0 6px 18px rgba(0,0,0,.22);transition:transform .08s,filter .15s;touch-action:manipulation}
.ty-b:hover{filter:brightness(1.08)}.ty-b:active{transform:translateY(2px) scale(.98)}.ty-b:disabled{opacity:.45}.ty-ui :focus-visible{outline:3px solid #fff;outline-offset:2px}.ty-ui button.ty-b.ghost{background:rgba(12,16,24,.55);backdrop-filter:blur(8px)}
.ty-p{pointer-events:auto;display:flex;flex-direction:column;gap:12px;background:var(--ty-panel,rgba(16,20,30,.82));backdrop-filter:blur(14px);border-radius:calc(var(--ty-round,14px) + 6px);padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.35);max-height:calc(100vh - 40px);overflow:auto}.ty-p h2{margin:0;font-size:26px;line-height:1.1;text-align:center}
.ty-bar{height:16px;width:180px;border-radius:9px;background:rgba(0,0,0,.45);overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.18)}.ty-bar i{display:block;height:100%;border-radius:9px;background:var(--ty-main,#2f6df6);transition:width .2s}
.ty-r{display:flex;align-items:center;gap:12px;justify-content:space-between;min-height:44px}.ty-r input[type=range]{flex:1;min-width:110px;accent-color:var(--ty-main,#2f6df6);height:32px}.ty-r input[type=checkbox]{width:26px;height:26px;accent-color:var(--ty-main,#2f6df6)}.ty-ui input[type=text]{pointer-events:auto;font:inherit;font-size:16px;min-height:46px;border-radius:12px;border:0;padding:0 14px;background:#fff;color:#111}
.ty-toast{align-self:center;background:rgba(12,16,24,.85);padding:10px 18px;border-radius:99px;animation:ty-in .25s}.ty-fade{position:absolute;inset:0;transition:opacity .3s;opacity:0}.ty-stick{pointer-events:auto;touch-action:none;width:124px;height:124px;border-radius:50%;background:rgba(255,255,255,.13);box-shadow:inset 0 0 0 2px rgba(255,255,255,.35);position:relative}.ty-stick i{position:absolute;left:35px;top:35px;width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.75);box-shadow:0 2px 8px rgba(0,0,0,.3)}
.ty-key{pointer-events:auto;touch-action:none;width:74px;height:74px;border-radius:50%;background:rgba(255,255,255,.2);box-shadow:inset 0 0 0 2px rgba(255,255,255,.4);display:grid;place-items:center;font-size:15px}.ty-key.on{background:rgba(255,255,255,.5)}@keyframes ty-in{from{opacity:0;transform:translateY(8px)}}@media(prefers-reduced-motion:reduce){.ty-ui *{animation:none!important;transition:none!important}}`;
const PLACE = {
  'top left': 'top:0;left:0;align-items:flex-start',
  top: 'top:0;left:50%;transform:translateX(-50%);align-items:center;text-align:center',
  'top right': 'top:0;right:0;align-items:flex-end;text-align:right',
  left: 'top:50%;left:0;transform:translateY(-50%);align-items:flex-start',
  center: 'top:50%;left:50%;transform:translate(-50%,-50%);align-items:center;text-align:center;width:max-content',
  right: 'top:50%;right:0;transform:translateY(-50%);align-items:flex-end;text-align:right',
  'bottom left': 'bottom:0;left:0;align-items:flex-start',
  bottom: 'bottom:0;left:50%;transform:translateX(-50%);align-items:center;text-align:center;width:max-content',
  'bottom right': 'bottom:0;right:0;align-items:flex-end;text-align:right',
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
export class UI {
  constructor(app) {
    this.app = app;
    this.spots = {};
  }
  get root() {
    if (this._r) return this._r;
    if (!document.getElementById('ty-css')) {
      const s = el('style');
      s.id = 'ty-css';
      s.textContent = CSS;
      document.head.append(s);
    }
    const r = (this._r = el('div', 'ty-ui')),
      c = this.app.canvas,
      box = c.parentElement || document.body;
    if (getComputedStyle(c).position === 'fixed') {
      r.style.position = 'fixed';
    } else if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    box.append(r);
    return r;
  }
  spot(at = 'top left') {
    if (at instanceof Box) return at.el;
    if (Array.isArray(at)) {
      const s = el('div', 'ty-s');
      s.style.cssText = `left:${at[0]}px;top:${at[1]}px;padding:0`;
      this.root.append(s);
      return s;
    }
    if (!PLACE[at]) at = at.split(' ').reverse().join(' ') in PLACE ? at.split(' ').reverse().join(' ') : 'top left';
    if (!this.spots[at]) {
      const s = (this.spots[at] = el('div', 'ty-s'));
      s.style.cssText = PLACE[at];
      this.root.append(s);
    }
    return this.spots[at];
  }
  put(e, o) {
    if (o.color) e.style.color = o.color;
    if (o.size) e.style.fontSize = o.size + 'px';
    if (o.weight) e.style.fontWeight = o.weight;
    if (o.width) e.style.width = typeof o.width === 'number' ? o.width + 'px' : o.width;
    if (o.style) e.style.cssText += o.style;
    this.spot(o.at).append(e);
    return new Box(this, e);
  }
  theme(o) {
    for (const [k, v] of Object.entries({
      main: o.color,
      ink: o.text,
      on: o.on,
      font: o.font,
      round: o.round != null ? o.round + 'px' : null,
      panel: o.panel,
    }))
      if (v) this.root.style.setProperty('--ty-' + k, v);
    return this;
  }
  text(t, o = {}) {
    return this.put(el('div', 'ty-t', t), o);
  }
  button(label, fn, o = {}) {
    const b = el('button', 'ty-b' + (o.quiet ? ' ghost' : ''), label);
    b.type = 'button';
    b.onclick = e => {
      this.app.sound.unlock();
      if (o.sound !== false) this.app.sfx(o.sound || 'click');
      fn?.(e);
    };
    if (o.back) b.style.background = o.back;
    return this.put(b, o);
  }
  bar(o = {}) {
    const b = el('div', 'ty-bar'),
      i = el('i');
    b.setAttribute('role', 'progressbar');
    if (o.fill) i.style.background = o.fill;
    b.append(i);
    const h = this.put(b, { ...o, color: null });
    Object.defineProperty(h, 'value', {
      get: () => h._v,
      set: v => {
        h._v = v;
        i.style.width = Math.max(0, Math.min(1, v)) * 100 + '%';
        b.setAttribute('aria-valuenow', Math.round(v * 100));
      },
    });
    h.value = o.value ?? 1;
    return h;
  }
  slider(label, o = {}) {
    const r = el('label', 'ty-r', label),
      i = el('input');
    i.type = 'range';
    i.min = o.min ?? 0;
    i.max = o.max ?? 1;
    i.step = o.step ?? 0.01;
    i.value = o.value ?? 0.5;
    i.oninput = () => o.change?.(+i.value);
    r.style.pointerEvents = 'auto';
    r.append(i);
    const h = this.put(r, o);
    Object.defineProperty(h, 'value', {
      get: () => +i.value,
      set: v => {
        i.value = v;
      },
    });
    return h;
  }
  toggle(label, o = {}) {
    const r = el('label', 'ty-r', label),
      i = el('input');
    i.type = 'checkbox';
    i.checked = !!o.value;
    i.onchange = () => o.change?.(i.checked);
    r.style.pointerEvents = 'auto';
    r.append(i);
    const h = this.put(r, o);
    Object.defineProperty(h, 'value', {
      get: () => i.checked,
      set: v => {
        i.checked = v;
      },
    });
    return h;
  }
  field(o = {}) {
    const i = el('input');
    i.type = 'text';
    i.placeholder = o.hint || '';
    i.setAttribute('aria-label', o.label || o.hint || 'Text');
    i.value = o.value || '';
    i.oninput = () => o.change?.(i.value);
    i.onkeydown = e => {
      if (e.key === 'Enter') {
        o.done?.(i.value);
        i.blur();
      }
    };
    const h = this.put(i, o);
    Object.defineProperty(h, 'value', {
      get: () => i.value,
      set: v => {
        i.value = v;
      },
    });
    return h;
  }
  image(src, o = {}) {
    const i = el('img');
    i.src = src;
    i.alt = o.alt || '';
    i.style.maxWidth = '100%';
    return this.put(i, o);
  }
  panel(o = {}) {
    const p = el('div', 'ty-p');
    if (o.title) p.append(el('h2', '', o.title));
    return this.put(p, { at: 'center', ...o });
  }
  menu(title, items, o = {}) {
    const p = this.panel({ title, ...o });
    if (o.text) p.text(o.text, { style: 'text-align:center;text-shadow:none;font-weight:500;max-width:34ch' });
    let first = true;
    for (const [k, f] of Object.entries(items)) {
      p.button(
        k,
        () => {
          if (f?.(p) !== true) p.remove();
        },
        { quiet: !first, width: '100%' },
      );
      first = false;
    }
    p.el.querySelector('button')?.focus({ preventScroll: true });
    return p;
  }
  toast(t, s = 2) {
    const h = this.put(el('div', 'ty-toast', t), { at: 'bottom' });
    h.el.setAttribute('role', 'status');
    setTimeout(() => h.remove(), s * 1000);
    return h;
  }
  async fade(color = '#000', time = 0.35) {
    const f = el('div', 'ty-fade');
    f.style.background = color;
    f.style.transitionDuration = time + 's';
    this.root.append(f);
    f.offsetWidth;
    f.style.opacity = 1;
    await new Promise(r => setTimeout(r, time * 1000));
    return () => {
      f.style.opacity = 0;
      setTimeout(() => f.remove(), time * 1000);
    };
  } // returns a function that fades back in
  // touch controls: shown on touch screens, or always with { always: true }
  stick(o = {}) {
    const I = this.app.input,
      side = o.side || 'left';
    if (!o.always && !I.touch) return null;
    const s = el('div', 'ty-stick'),
      k = el('i'),
      st = (I.sticks[side] = { x: 0, y: 0 });
    s.append(k);
    s.setAttribute('aria-label', side + ' stick');
    let id = null;
    const set = e => {
        const r = s.getBoundingClientRect();
        let x = ((e.clientX - r.left) / r.width) * 2 - 1,
          y = ((e.clientY - r.top) / r.height) * 2 - 1;
        const l = Math.hypot(x, y);
        if (l > 1) {
          x /= l;
          y /= l;
        }
        st.x = Math.abs(x) < 0.08 ? 0 : x;
        st.y = Math.abs(y) < 0.08 ? 0 : -y;
        k.style.transform = `translate(${x * 36}px,${y * 36}px)`;
        this.app.wake();
      },
      end = () => {
        id = null;
        st.x = st.y = 0;
        k.style.transform = '';
      };
    s.onpointerdown = e => {
      id = e.pointerId;
      s.setPointerCapture(id);
      this.app.sound.unlock();
      set(e);
    };
    s.onpointermove = e => {
      if (e.pointerId === id) set(e);
    };
    s.onpointerup = s.onpointercancel = end;
    return this.put(s, { at: 'bottom ' + side, ...o });
  }
  key(action, o = {}) {
    const I = this.app.input;
    if (!o.always && !I.touch) return null;
    const b = el('div', 'ty-key', o.label || action),
      n = 'touch ' + action;
    (I.actions[action] ||= [action]).push(n);
    b.setAttribute('role', 'button');
    b.onpointerdown = e => {
      b.setPointerCapture(e.pointerId);
      I.held.add(n);
      I.now.add(n);
      b.classList.add('on');
      this.app.sound.unlock();
      this.app.wake();
    };
    b.onpointerup = b.onpointercancel = () => {
      I.held.delete(n);
      I.up_.add(n);
      b.classList.remove('on');
    };
    return this.put(b, { at: 'bottom right', ...o });
  }
  clear() {
    this.root.replaceChildren();
    this.spots = {};
  }
  destroy() {
    this._r?.remove();
  }
}
class Box {
  // a piece of UI; panels can hold more
  constructor(ui, e) {
    this.ui = ui;
    this.el = e;
  }
  get text_() {
    return this.el.textContent;
  }
  set text_(t) {
    this.el.textContent = t;
  }
  set(t) {
    if (this.last !== t) this.el.textContent = this.last = t;
    return this;
  }
  get visible() {
    return this.el.style.display !== 'none';
  }
  set visible(v) {
    this.el.style.display = v ? '' : 'none';
  }
  remove() {
    this.el.remove();
  }
}
for (const k of ['text', 'button', 'bar', 'slider', 'toggle', 'field', 'image'])
  Box.prototype[k] = function (...a) {
    const i = k === 'button' ? 2 : k === 'bar' || k === 'field' ? 0 : 1;
    a[i] = { ...(a[i] || {}), at: this };
    return this.ui[k](...a);
  };
