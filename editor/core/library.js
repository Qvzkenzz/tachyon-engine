// Ready-made scripts and prefabs. They are ordinary ones: adding one copies it into the project, where it can be changed.
const S = (about, code) => ({ about, code: `// ${about}\n${code.trim()}\n` });

export const SCRIPTS = {
  Spin: S(
    'Turns round and round',
    `
export default class Spin {
  speed = 90; // -720 to 720, degrees a second
  axis = 'y'; // x, y, z

  update(dt) {
    this.object['turn' + this.axis.toUpperCase()] += rad(this.speed) * dt;
  }
}`,
  ),
  Bob: S(
    'Floats gently up and down',
    `
export default class Bob {
  height = 0.2; // 0 to 5, metres up and down
  speed = 2; // 0 to 10

  start() {
    this.middle = this.object.y;
    this.time = random(0, 6);
  }

  update(dt) {
    this.time += dt * this.speed;
    this.object.y = this.middle + Math.sin(this.time) * this.height;
  }
}`,
  ),
  Collect: S(
    'The player picks this up by touching it',
    `
export default class Collect {
  adds = 1; // -100 to 100
  to = 'score'; // the value in game.state that goes up
  reach = 1.3; // 0.1 to 10, metres
  effect = 'stars'; // stars, sparks, confetti, magic, ring, none
  plays = 'coin'; // sound

  update() {
    const player = this.game.player;
    if (!player || this.object.distanceTo(player) > this.reach) return;

    const state = this.game.state;
    state[this.to] = (state[this.to] || 0) + this.adds;
    if (this.plays) this.game.sfx(this.plays);
    if (this.effect !== 'none') this.game.burst(this.effect, this.object);
    this.game.send('collected', this.object);
    this.object.remove();
  }
}`,
  ),
  Win: S(
    'Ends the level when the player gets here',
    `
export default class Win {
  message = 'You made it!';
  needs = 0; // 0 to 1000, whole. How much of the value below the player must have first
  value = 'score'; // the value in game.state to check
  next = null; // scene to open after this one. Empty shows a menu
  reach = 1.8; // 0.5 to 20, metres

  update() {
    const player = this.game.player;
    if (this.done || !player || this.object.distanceTo(player) > this.reach) return;

    const have = this.game.state[this.value] || 0;
    if (have < this.needs) {
      if (!this.told) this.game.toast('You still need ' + (this.needs - have) + ' more', 2);
      this.told = true;
      this.game.after(2.5, () => { this.told = false; });
      return;
    }

    this.done = true;
    player.frozen = true;
    this.game.sfx('win');
    this.game.burst('confetti', this.object, { count: 80 });
    this.game.after(1.2, () => {
      if (this.next) this.game.load(this.next);
      else this.game.menu(this.message, { 'Play again': () => this.game.restart() });
    });
  }
}`,
  ),
  Health: S(
    'Life that goes down when something hurts it',
    `
export default class Health {
  life = 3; // 1 to 1000, whole
  shows = 'health'; // the value in game.state to keep up to date. Empty for none
  safe = 0.8; // 0 to 10, seconds before it can be hurt again
  loses = 'restart'; // restart, respawn, remove

  start() {
    this.left = this.life;
    this.until = 0;
    this.home = this.object.world;
    this.show();
  }

  show() {
    if (!this.shows) return;
    this.game.state[this.shows] = this.left;
    this.game.state[this.shows + 'Bar'] = this.left / this.life;
  }

  // Other scripts call these, like: thing.get('Health').hurt(1)
  heal(amount = 1) {
    this.left = Math.min(this.life, this.left + amount);
    this.show();
  }

  hurt(amount = 1) {
    if (this.left <= 0 || this.game.time < this.until) return;
    this.until = this.game.time + this.safe;
    this.left -= amount;
    this.show();
    this.game.sfx('hit');
    this.game.burst('sparks', this.object);
    this.object.send('hurt', this.left);
    if (this.object === this.game.player) this.camera.shake(0.3);
    if (this.left <= 0) this.lose();
  }

  lose() {
    this.object.send('lost');
    this.game.send('gone', this.object);
    if (this.loses === 'remove') {
      this.game.burst('smoke', this.object);
      this.object.remove();
    } else if (this.loses === 'respawn') {
      this.object.at(...this.home);
      this.left = this.life;
      this.show();
    } else {
      this.object.frozen = true;
      this.game.sfx('lose');
      this.game.after(1.4, () => this.game.restart());
    }
  }
}`,
  ),
  Heal: S(
    'Gives life back when the player touches it',
    `
export default class Heal {
  life = 1; // 1 to 100, whole
  reach = 1.3; // 0.1 to 10, metres

  update() {
    const player = this.game.player;
    if (!player || this.object.distanceTo(player) > this.reach) return;
    const health = player.get('Health');
    if (health && health.left >= health.life) return;
    health?.heal(this.life);
    this.game.sfx('power');
    this.game.burst('magic', this.object);
    this.object.remove();
  }
}`,
  ),
  Danger: S(
    'Hurts whatever touches it. The other thing needs a Health script',
    `
export default class Danger {
  damage = 1; // 0 to 1000
  reach = 1.1; // 0.1 to 20, metres
  tag = ''; // Only hurts things with this tag. Empty hurts the player
  push = 5; // 0 to 40, how hard it knocks back

  update() {
    const all = this.tag ? this.game.findAll(this.tag) : [this.game.player];
    for (const other of all) {
      if (!other || other === this.object || this.object.distanceTo(other) > this.reach) continue;
      const health = other.get('Health');
      if (!health || this.game.time < health.until) continue;
      health.hurt(this.damage);
      if (other.walker && this.push) other.walker.vy = this.push;
    }
  }
}`,
  ),
  Mover: S(
    'Goes back and forth, like a lift or a moving platform',
    `
export default class Mover {
  by = [0, 3, 0]; // metres to move
  time = 3; // 0.2 to 60, seconds one way
  wait = 0.5; // 0 to 60, seconds at each end
  smooth = true; // starts and stops gently

  start() {
    this.from = [this.object.x, this.object.y, this.object.z];
    this.clock = 0;
  }

  fixed(dt) {
    const leg = this.time + this.wait;
    this.clock = (this.clock + dt) % (leg * 2);
    const back = this.clock >= leg;
    let k = Math.min(1, (this.clock - (back ? leg : 0)) / this.time);
    if (this.smooth) k = smoothstep(0, 1, k);
    if (back) k = 1 - k;
    this.object.at(...this.from.map((v, i) => v + this.by[i] * k));
  }
}`,
  ),
  Door: S(
    'Slides open when the player comes near',
    `
export default class Door {
  open = [0, 2.6, 0]; // metres to slide
  near = 3; // 0.5 to 30, metres
  time = 0.5; // 0.1 to 10, seconds
  needs = ''; // A value in game.state the player must have, like key

  start() {
    this.shut = [this.object.x, this.object.y, this.object.z];
    this.k = 0;
  }

  fixed(dt) {
    const player = this.game.player;
    const here = this.here ||= this.object.world;
    const close = player && Math.hypot(player.x - here[0], player.z - here[2]) < this.near;
    const may = !this.needs || this.game.state[this.needs];
    const was = this.k;
    this.k = clamp(this.k + (close && may ? dt : -dt) / this.time, 0, 1);
    if (was === 0 && this.k > 0) this.game.sfx('whoosh');
    const s = smoothstep(0, 1, this.k);
    if (was !== this.k) this.object.at(...this.shut.map((v, i) => v + this.open[i] * s));
  }
}`,
  ),
  JumpPad: S(
    'Throws the player up in the air',
    `
export default class JumpPad {
  power = 16; // 1 to 60, metres a second
  reach = 1; // 0.2 to 10, metres

  update() {
    const player = this.game.player;
    if (!player?.walker || this.game.time < (this.next || 0)) return;
    const flat = Math.hypot(player.x - this.object.world[0], player.z - this.object.world[2]);
    if (flat > this.reach || Math.abs(player.world[1] - this.object.world[1]) > 1.4) return;
    this.next = this.game.time + 0.4;
    player.walker.vy = this.power;
    this.game.sfx('boing');
    this.game.burst('ring', this.object);
  }
}`,
  ),
  Teleport: S(
    'Sends the player to another object',
    `
export default class Teleport {
  to = null; // object
  reach = 1.2; // 0.2 to 10, metres

  update() {
    const player = this.game.player;
    if (!player || !this.to || this.game.time < (this.game.state.teleported || 0)) return;
    if (this.object.distanceTo(player) > this.reach) return;
    this.game.state.teleported = this.game.time + 1;
    this.game.burst('magic', player);
    player.at(this.to.world[0], this.to.world[1] + 1, this.to.world[2]);
    this.game.burst('magic', player);
    this.game.sfx('power');
  }
}`,
  ),
  Checkpoint: S(
    'The player comes back here after falling',
    `
export default class Checkpoint {
  reach = 1.8; // 0.5 to 20, metres
  color = '#ffffff'; // its color once reached

  update() {
    const player = this.game.player;
    if (this.done || !player || this.object.distanceTo(player) > this.reach) return;
    this.done = true;
    this.game.state.checkpoint = this.object.world;
    this.game.toast('Checkpoint', 1.5);
    this.game.sfx('ring');
    this.game.burst('ring', this.object);
    for (const part of [this.object, ...this.object.children]) if (part.tag === 'light up') part.paint({ glow: this.color, glowPower: 2 });
  }

  on_respawn(player) {
    if (this.done && this.game.state.checkpoint === this.object.world) return;
    const at = this.game.state.checkpoint;
    if (at && player) player.at(at[0], at[1] + 1, at[2]);
  }
}`,
  ),
  Spawner: S(
    'Makes copies of a prefab again and again',
    `
export default class Spawner {
  prefab = null; // prefab
  every = 2; // 0.1 to 120, seconds
  most = 10; // 1 to 500, whole. How many at once
  area = 8; // 0 to 200, metres round this object
  faster = 0; // 0 to 1, how much quicker it gets each time

  start() {
    this.made = [];
    this.wait = this.every;
  }

  update(dt) {
    this.wait -= dt;
    if (this.wait > 0 || !this.prefab) return;
    this.wait = this.every;
    this.every = Math.max(0.15, this.every * (1 - this.faster * 0.1));
    this.made = this.made.filter(thing => !thing.gone);
    if (this.made.length >= this.most) return;
    const turn = random(0, Math.PI * 2);
    const far = Math.sqrt(random(0.2, 1)) * this.area;
    const [x, y, z] = this.object.world;
    this.made.push(this.game.spawn(this.prefab, [x + Math.cos(turn) * far, y, z + Math.sin(turn) * far]));
  }
}`,
  ),
  Shoot: S(
    'Fires a prefab where the camera looks',
    `
export default class Shoot {
  prefab = null; // prefab to fire. Give it the Bullet script
  every = 0.2; // 0.02 to 5, seconds between shots
  height = 1.3; // 0 to 5, metres above its feet
  plays = 'laser'; // sound

  update(dt) {
    this.wait = (this.wait || 0) - dt;
    if (!this.prefab || this.wait > 0 || !(this.input.down('fire') || this.input.down('click'))) return;
    this.wait = this.every;
    const forward = this.camera.forward;
    const [x, y, z] = this.object.world;
    const from = [x + forward[0] * 0.6, y + this.height + forward[1] * 0.6, z + forward[2] * 0.6];
    const shot = this.game.spawn(this.prefab, from);
    shot.face([from[0] + forward[0], from[1] + forward[1], from[2] + forward[2]]);
    const bullet = shot.get('Bullet');
    if (bullet) bullet.dir = forward;
    if (this.plays) this.game.sfx(this.plays);
  }
}`,
  ),
  Bullet: S(
    'Flies forward and hurts what it hits',
    `
export default class Bullet {
  speed = 30; // 1 to 300, metres a second
  damage = 1; // 0 to 1000
  tag = 'enemy'; // Hurts things with this tag
  reach = 0.9; // 0.1 to 10, metres
  lasts = 2; // 0.1 to 30, seconds

  start() {
    this.dir = this.object.forward;
  }

  update(dt) {
    const step = this.speed * dt;
    const dir = this.dir;
    const from = this.object.world;

    // look along the way first, so fast bullets can't skip through a wall
    const wall = this.game.raycast(from, dir, step + 0.2);
    for (const other of this.game.findAll(this.tag)) {
      const middle = [other.world[0], other.world[1] + 0.8, other.world[2]];
      const away = Math.hypot(...middle.map((v, i) => v - from[i]));
      if (away > this.reach + step) continue;
      other.get('Health')?.hurt(this.damage);
      this.pop();
      return;
    }
    if (wall && !wall.thing.get?.('Bullet') && wall.thing !== this.game.player) return this.pop();

    this.object.at(from[0] + dir[0] * step, from[1] + dir[1] * step, from[2] + dir[2] * step);
    this.lasts -= dt;
    if (this.lasts <= 0) this.object.remove();
  }

  pop() {
    this.game.burst('sparks', this.object, { count: 10 });
    this.object.remove();
  }
}`,
  ),
  Follow: S(
    'Glides after something, like a pet or a ghost',
    `
export default class Follow {
  target = null; // object. Empty follows the player
  speed = 3; // 0 to 50, metres a second
  distance = 2; // 0 to 50, metres to keep away
  face = true; // looks where it goes

  update(dt) {
    const target = this.target || this.game.player;
    if (!target || target.gone) return;
    const [x, , z] = target.world;
    const dx = x - this.object.x, dz = z - this.object.z, away = Math.hypot(dx, dz);
    if (this.face && away > 0.1) this.object.turnY = Math.atan2(dx, dz);
    if (away <= this.distance) return;
    const step = Math.min(away - this.distance, this.speed * dt);
    this.object.x += dx / away * step;
    this.object.z += dz / away * step;
  }
}`,
  ),
  LookAt: S(
    'Always turns to face something',
    `
export default class LookAt {
  target = null; // object. Empty looks at the player
  within = 0; // 0 to 200, metres. 0 is always

  update() {
    const target = this.target || this.game.player;
    if (!target || target.gone) return;
    if (this.within && this.object.distanceTo(target) > this.within) return;
    this.object.face(target);
  }
}`,
  ),
  Talk: S(
    'Says something when the player comes near',
    `
export default class Talk {
  says = 'Hello! Nice to see you.';
  near = 3; // 0.5 to 30, metres
  again = 6; // 1 to 120, seconds before it speaks again

  update() {
    const player = this.game.player;
    if (!player || this.object.distanceTo(player) > this.near || this.game.time < (this.next || 0)) return;
    this.next = this.game.time + this.again;
    this.object.watch?.(player);
    this.object.say(this.says);
    this.game.sfx('pop');
  }
}`,
  ),
  Timer: S(
    'Counts down. When time is up the level starts again',
    `
export default class Timer {
  seconds = 60; // 1 to 3600
  shows = 'time'; // the value in game.state to keep up to date
  message = 'Time is up';

  start() {
    this.left = this.seconds;
  }

  update(dt) {
    if (this.done) return;
    this.left = Math.max(0, this.left - dt);
    this.game.state[this.shows] = Math.ceil(this.left);
    if (this.left > 0) return;
    this.done = true;
    this.game.sfx('lose');
    this.game.menu(this.message, { 'Try again': () => this.game.restart() });
  }

  on_collected() {
    if (this.bonus) this.left += this.bonus;
  }

  bonus = 0; // 0 to 60, seconds added for each thing collected
}`,
  ),
  Explode: S(
    'Blows up when it is hit hard or tapped',
    `
export default class Explode {
  power = 14; // 1 to 200
  radius = 6; // 0.5 to 50, metres
  breaks = 9; // 0 to 100, how hard a hit sets it off

  tap() { this.boom(); }
  hit(other, speed) { if (speed > this.breaks) this.boom(); }
  on_boom(at) { if (!this.gone && this.object.distanceTo(at) < this.radius * 0.8) this.game.after(0.12, () => this.boom()); }

  boom() {
    if (this.gone) return;
    this.gone = true;
    const at = this.object.world;
    this.game.sfx('explosion');
    this.game.burst('fire', at, { count: 40, scale: 2 });
    this.game.burst('smoke', at, { count: 20, scale: 2 });
    this.camera.shake(0.5);
    this.physics?.blast(at, this.radius, this.power);
    this.object.remove();
    this.game.send('boom', at);
  }
}`,
  ),
  Vanish: S(
    'Takes itself away after a while',
    `
export default class Vanish {
  after = 3; // 0.05 to 600, seconds
  shrink = true; // gets smaller first

  start() {
    this.game.after(this.after, async () => {
      if (this.shrink) await this.object.tween({ scale: 0.01 }, 0.25);
      this.object.remove();
    });
  }
}`,
  ),
  Patrol: S(
    'Walks to and fro in a line, for simple enemies',
    `
export default class Patrol {
  distance = 4; // 0.5 to 100, metres each way
  speed = 2; // 0 to 30, metres a second
  sideways = true; // left and right. Off goes forward and back

  start() {
    this.home = this.sideways ? this.object.x : this.object.z;
    this.way = 1;
  }

  update(dt) {
    const axis = this.sideways ? 'x' : 'z';
    this.object[axis] += this.way * this.speed * dt;
    if (Math.abs(this.object[axis] - this.home) > this.distance) {
      this.way = -Math.sign(this.object[axis] - this.home);
    }
    this.object.turnY = this.sideways ? this.way * Math.PI / 2 : this.way > 0 ? 0 : Math.PI;
  }
}`,
  ),
  Stomp: S(
    'The player beats this by jumping on its head',
    `
export default class Stomp {
  height = 0.6; // 0 to 10, metres. How far above its middle counts as the head
  reach = 0.9; // 0.1 to 10, metres
  bounce = 9; // 0 to 40, how high the player bounces off
  adds = 1; // 0 to 100, whole. Added to the score
  damage = 1; // 0 to 100, what a touch from the side costs

  update() {
    const player = this.game.player;
    if (!player || this.gone) return;
    const dx = Math.hypot(player.x - this.object.x, player.z - this.object.z);
    const dy = player.y - this.object.y;
    if (dx > this.reach || Math.abs(dy) > this.height + 0.8) return;

    if (dy > this.height * 0.5 && player.walker?.vy < 0) {
      this.gone = true;
      player.walker.vy = this.bounce;
      this.game.state.score = (this.game.state.score || 0) + this.adds;
      this.game.sfx('pop');
      this.game.burst('dust', this.object);
      this.object.tween({ scale: 0.05 }, 0.12).then(() => this.object.remove());
    } else {
      player.get('Health')?.hurt(this.damage);
    }
  }
}`,
  ),
  DayNight: S(
    'Moves the sun, so a day passes while you play',
    `
export default class DayNight {
  hour = 9; // 0 to 24, when the game starts
  minutes = 4; // 0.2 to 120, real minutes for a whole day

  start() {
    this.now = this.hour;
    this.next = 0;
  }

  update(dt) {
    this.now = (this.now + dt * 24 / (this.minutes * 60)) % 24;
    this.game.state.hour = Math.floor(this.now);
    this.next -= dt;
    if (this.next > 0) return;
    this.next = 0.25;
    this.app.sky({ time: this.now });
  }
}`,
  ),
};

// ---------- prefabs ----------
const m = (shape, size, color, more) => ({ shape, size, color, ...more }),
  part = (name, at, mesh, more) => ({ name, at, mesh, ...more }),
  WOOD = '#8a5a35',
  DARK = '#5d3c25',
  STONE = '#9b9a96',
  LEAF = '#5f9a45',
  IRON = '#3a3f46';
export const PROPS = {
  Tree: {
    make: {
      body: { type: 'fixed', shape: 'capsule', size: [0.5, 3, 0.5] },
      children: [
        part('Trunk', [0, 1.05, 0], m('cylinder', [0.34, 2.1, 0.34], '#74503a', { rough: 0.95 })),
        part('Leaves', [0, 3, 0], m('blob', [2.7, 2.4, 2.7], LEAF, { rough: 0.9, leaf: 0.35, seed: 3 })),
        part('Top', [0.35, 4.1, 0.1], m('blob', [1.7, 1.5, 1.7], '#6fae50', { rough: 0.9, leaf: 0.35, seed: 8 })),
      ],
    },
  },
  Pine: {
    make: {
      body: { type: 'fixed', shape: 'capsule', size: [0.5, 3, 0.5] },
      children: [
        part('Trunk', [0, 0.5, 0], m('cylinder', [0.3, 1, 0.3], '#6a4630', { rough: 0.95 })),
        part('Low', [0, 1.7, 0], m('cone', [2.3, 1.9, 2.3], '#2f6b46', { rough: 0.9, detail: 9 })),
        part('Middle', [0, 2.7, 0], m('cone', [1.8, 1.7, 1.8], '#37784f', { rough: 0.9, detail: 9 })),
        part('High', [0, 3.6, 0], m('cone', [1.2, 1.5, 1.2], '#438a5b', { rough: 0.9, detail: 9 })),
      ],
    },
  },
  Bush: {
    make: {
      children: [
        part('Leaves', [0, 0.4, 0], m('blob', [1.5, 1, 1.4], '#6a9f48', { rough: 0.9, leaf: 0.3, seed: 5 })),
        part('Leaves 2', [0.6, 0.3, 0.2], m('blob', [0.9, 0.7, 0.9], '#79b055', { rough: 0.9, leaf: 0.3, seed: 9 })),
      ],
    },
  },
  Rock: { make: { mesh: m('rock', [1.8, 1.2, 1.5], '#8f8e8a', { rough: 0.95, seed: 4 }), body: 'fixed' } },
  Flower: {
    make: {
      children: [
        part('Stem', [0, 0.2, 0], m('cylinder', [0.035, 0.4, 0.035], '#4f8a3c')),
        part('Petals', [0, 0.41, 0.01], m('star', [0.34, 0.34, 0.05], '#ff8fb3', { rough: 0.8 }), { turn: [-72, 0, 0] }),
        part('Middle', [0, 0.43, 0.02], m('sphere', [0.12, 0.08, 0.12], '#ffd23f')),
      ],
    },
  },
  Mushroom: {
    make: {
      children: [
        part('Stem', [0, 0.22, 0], m('cylinder', [0.2, 0.44, 0.2], '#f3ead8')),
        part('Cap', [0, 0.5, 0], m('sphere', [0.72, 0.46, 0.72], '#e8483f', { rough: 0.5 })),
        part('Dot', [0.16, 0.68, 0.12], m('sphere', [0.12, 0.06, 0.12], '#ffffff')),
        part('Dot 2', [-0.17, 0.66, 0.05], m('sphere', [0.1, 0.06, 0.1], '#ffffff')),
        part('Dot 3', [0.02, 0.67, -0.2], m('sphere', [0.11, 0.06, 0.11], '#ffffff')),
      ],
    },
  },
  Cactus: {
    make: {
      body: { type: 'fixed', shape: 'capsule', size: [0.7, 2.4, 0.7] },
      children: [
        part('Middle', [0, 1.1, 0], m('capsule', [0.6, 2.2, 0.6], '#4f9a5b', { rough: 0.8 })),
        part('Arm', [0.55, 1.3, 0], m('capsule', [0.32, 0.9, 0.32], '#4f9a5b', { rough: 0.8 })),
        part('Arm 2', [-0.5, 1.6, 0], m('capsule', [0.28, 0.7, 0.28], '#4f9a5b', { rough: 0.8 })),
      ],
    },
  },
  Cloud: {
    make: {
      children: [
        part('Puff', [0, 0, 0], m('sphere', [2.6, 1.6, 1.8], '#ffffff', { rough: 1, shadow: false })),
        part('Puff 2', [1.3, -0.15, 0.1], m('sphere', [1.9, 1.2, 1.4], '#ffffff', { rough: 1, shadow: false })),
        part('Puff 3', [-1.4, -0.2, 0], m('sphere', [2, 1.1, 1.5], '#ffffff', { rough: 1, shadow: false })),
      ],
    },
  },
  Crate: {
    make: {
      mesh: m('box', [1, 1, 1], '#b8844f', { bevel: 0.04, rough: 0.85 }),
      body: {},
      children: [
        part('Band', [0, 0.4, 0], m('box', [1.04, 0.14, 1.04], DARK, { rough: 0.9 })),
        part('Band 2', [0, -0.4, 0], m('box', [1.04, 0.14, 1.04], DARK, { rough: 0.9 })),
      ],
    },
  },
  Barrel: {
    make: {
      mesh: m('cylinder', [0.8, 1.1, 0.8], '#a86a3d', { rough: 0.8 }),
      body: {},
      children: [
        part('Ring', [0, 0.32, 0], m('cylinder', [0.86, 0.09, 0.86], IRON, { metal: 1, rough: 0.4 })),
        part('Ring 2', [0, -0.32, 0], m('cylinder', [0.86, 0.09, 0.86], IRON, { metal: 1, rough: 0.4 })),
      ],
    },
  },
  'Fuel drum': {
    needs: ['Explode'],
    make: {
      mesh: m('cylinder', [0.75, 1.1, 0.75], '#e8483f', { metal: 0.3, rough: 0.35 }),
      body: {},
      scripts: { Explode: {} },
      children: [part('Stripe', [0, 0.05, 0], m('cylinder', [0.77, 0.22, 0.77], '#ffd23f', { rough: 0.4 }))],
    },
  },
  Fence: {
    make: {
      body: { type: 'fixed', shape: 'box', size: [2, 1.1, 0.16] },
      children: [
        part('Post', [-0.9, 0.55, 0], m('box', [0.16, 1.1, 0.16], WOOD, { bevel: 0.03 })),
        part('Post 2', [0.9, 0.55, 0], m('box', [0.16, 1.1, 0.16], WOOD, { bevel: 0.03 })),
        part('Rail', [0, 0.8, 0], m('box', [2, 0.14, 0.08], '#a06c42', { bevel: 0.02 })),
        part('Rail 2', [0, 0.42, 0], m('box', [2, 0.14, 0.08], '#a06c42', { bevel: 0.02 })),
      ],
    },
  },
  'Lamp post': {
    make: {
      body: { type: 'fixed', shape: 'capsule', size: [0.3, 3, 0.3] },
      children: [
        part('Pole', [0, 1.5, 0], m('cylinder', [0.12, 3, 0.12], IRON, { metal: 0.8, rough: 0.45 })),
        part('Foot', [0, 0.1, 0], m('cylinder', [0.4, 0.2, 0.4], IRON, { metal: 0.8, rough: 0.45 })),
        part('Bulb', [0, 3.15, 0], m('sphere', [0.42, 0.42, 0.42], '#fff1cf', { glow: 3, shadow: false }), {
          light: { power: 26, radius: 10, color: '#ffd9a0' },
        }),
        part('Hat', [0, 3.42, 0], m('cone', [0.62, 0.22, 0.62], IRON, { metal: 0.8, rough: 0.45 })),
      ],
    },
  },
  Campfire: {
    make: {
      children: [
        part('Log', [0, 0.1, 0], m('cylinder', [0.2, 1.1, 0.2], '#6a4630', { rough: 1 }), { turn: [90, 30, 0] }),
        part('Log 2', [0, 0.14, 0], m('cylinder', [0.2, 1.1, 0.2], '#7a5236', { rough: 1 }), { turn: [90, 95, 0] }),
        part('Log 3', [0, 0.18, 0], m('cylinder', [0.2, 1, 0.2], '#6a4630', { rough: 1 }), { turn: [90, 155, 0] }),
        ...[0, 1, 2, 3, 4, 5, 6].map(i =>
          part(
            'Stone ' + (i + 1),
            [Math.round(Math.cos((i / 7) * 6.283) * 82) / 100, 0.1, Math.round(Math.sin((i / 7) * 6.283) * 82) / 100],
            m('rock', [0.34, 0.26, 0.32], STONE, { seed: i + 2, rough: 0.95 }),
          ),
        ),
        { name: 'Flames', at: [0, 0.25, 0], particles: 'fire', light: { power: 40, radius: 11, color: '#ff9a4a', flicker: 0.5 } },
      ],
    },
  },
  House: {
    make: {
      body: 'fixed',
      children: [
        part('Walls', [0, 1.4, 0], m('box', [4.4, 2.8, 3.6], '#f1e4cb', { rough: 0.9, bevel: 0.03 })),
        part('Roof', [0, 3.62, 0], m('pyramid', [5.4, 1.7, 4.6], '#c4553b', { rough: 0.8 })),
        part('Door', [0, 1, 1.82], m('box', [1, 2, 0.1], WOOD, { bevel: 0.03 })),
        part('Knob', [0.32, 1, 1.9], m('sphere', [0.1, 0.1, 0.1], '#e0b04a', { metal: 1, rough: 0.3 })),
        part('Window', [-1.45, 1.6, 1.82], m('box', [0.9, 0.9, 0.08], '#ffe9a8', { glow: 0.8 })),
        part('Window 2', [1.45, 1.6, 1.82], m('box', [0.9, 0.9, 0.08], '#ffe9a8', { glow: 0.8 })),
        part('Chimney', [1.3, 3.8, -0.6], m('box', [0.5, 1.3, 0.5], '#8d5a46', { rough: 0.95 })),
        part('Step', [0, 0.1, 2.15], m('box', [1.5, 0.2, 0.7], STONE, { rough: 0.95, bevel: 0.03 })),
      ],
    },
  },
  Bridge: {
    make: {
      body: 'fixed',
      children: [
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i =>
          part(
            'Plank ' + (i + 1),
            [0, 0, Math.round((i - 4.5) * 62) / 100],
            m('box', [2.2, 0.14, 0.54], i % 2 ? '#a06c42' : '#8f5e38', { bevel: 0.02, rough: 0.95 }),
          ),
        ),
        part('Rail', [1.05, 0.55, 0], m('box', [0.1, 0.1, 6.2], WOOD)),
        part('Rail 2', [-1.05, 0.55, 0], m('box', [0.1, 0.1, 6.2], WOOD)),
        ...[
          [1.05, -3],
          [1.05, 0],
          [1.05, 3],
          [-1.05, -3],
          [-1.05, 0],
          [-1.05, 3],
        ].map(([x, z], i) => part('Post ' + (i + 1), [x, 0.3, z], m('box', [0.14, 0.7, 0.14], DARK))),
      ],
    },
  },
  Coin: {
    needs: ['Spin', 'Collect'],
    make: {
      scripts: { Spin: { speed: 150 }, Collect: {} },
      children: [
        part('Disc', [0, 0.75, 0], m('cylinder', [0.64, 0.1, 0.64], '#ffc72e', { metal: 1, rough: 0.22 }), { turn: [90, 0, 0] }),
        part('Middle', [0, 0.75, 0], m('cylinder', [0.4, 0.13, 0.4], '#ffdf7a', { metal: 1, rough: 0.3 }), { turn: [90, 0, 0] }),
      ],
    },
  },
  Gem: {
    needs: ['Spin', 'Bob', 'Collect'],
    make: {
      scripts: { Spin: { speed: 80 }, Collect: { adds: 5, effect: 'magic' } },
      children: [
        part('Stone', [0, 0.9, 0], m('gem', [0.6, 0.78, 0.6], '#4fd3ff', { rough: 0.08, glow: 0.5 }), {
          scripts: { Bob: { height: 0.1 } },
        }),
      ],
    },
  },
  Heart: {
    needs: ['Spin', 'Bob', 'Heal'],
    make: {
      scripts: { Spin: { speed: 90 }, Heal: {} },
      children: [
        part('Shape', [0, 0.85, 0], m('heart', [0.7, 0.65, 0.28], '#ff4f6d', { rough: 0.3, glow: 0.25 }), {
          scripts: { Bob: { height: 0.1 } },
        }),
      ],
    },
  },
  Key: {
    needs: ['Spin', 'Collect'],
    make: {
      scripts: { Spin: { speed: 90 }, Collect: { to: 'key', plays: 'power' } },
      children: [
        part('Ring', [0, 1.1, 0], m('torus', [0.46, 0.46, 0.12], '#ffc72e', { metal: 1, rough: 0.25 }), { turn: [0, 0, 0] }),
        part('Stem', [0, 0.68, 0], m('box', [0.1, 0.56, 0.1], '#ffc72e', { metal: 1, rough: 0.25 })),
        part('Tooth', [0.12, 0.48, 0], m('box', [0.18, 0.08, 0.09], '#ffc72e', { metal: 1, rough: 0.25 })),
        part('Tooth 2', [0.1, 0.62, 0], m('box', [0.14, 0.08, 0.09], '#ffc72e', { metal: 1, rough: 0.25 })),
      ],
    },
  },
  Flag: {
    needs: ['Win'],
    make: {
      scripts: { Win: {} },
      children: [
        part('Pole', [0, 1.5, 0], m('cylinder', [0.09, 3, 0.09], '#e8e8e8', { metal: 0.6, rough: 0.35 })),
        part('Cloth', [0.55, 2.55, 0], m('box', [1.05, 0.7, 0.05], '#ff5a36', { rough: 0.8 })),
        part('Ball', [0, 3.05, 0], m('sphere', [0.2, 0.2, 0.2], '#ffc72e', { metal: 1, rough: 0.25 })),
        part('Foot', [0, 0.08, 0], m('cylinder', [0.8, 0.16, 0.8], STONE, { rough: 0.9 })),
      ],
    },
  },
  Checkpoint: {
    needs: ['Checkpoint'],
    make: {
      scripts: { Checkpoint: {} },
      children: [
        part('Foot', [0, 0.08, 0], m('cylinder', [1.6, 0.16, 1.6], '#5a6068', { rough: 0.6 })),
        part('Ring', [0, 0.17, 0], m('torus', [1.5, 1.5, 0.1], '#8fa0ad', { rough: 0.4 }), { turn: [90, 0, 0], tag: 'light up' }),
      ],
    },
  },
  'Moving platform': {
    needs: ['Mover'],
    make: {
      mesh: m('box', [3, 0.4, 3], '#e8edf2', { bevel: 0.06 }),
      body: 'moving',
      scripts: { Mover: { by: [0, 4, 0] } },
      children: [part('Edge', [0, -0.16, 0], m('box', [3.06, 0.14, 3.06], '#ff9f2e', { rough: 0.6 }))],
    },
  },
  'Jump pad': {
    needs: ['JumpPad'],
    make: {
      mesh: m('cylinder', [1.6, 0.24, 1.6], '#4a5058', { rough: 0.5 }),
      body: 'fixed',
      scripts: { JumpPad: {} },
      children: [part('Top', [0, 0.14, 0], m('cylinder', [1.25, 0.1, 1.25], '#35d07f', { glow: 0.8 }))],
    },
  },
  Spikes: {
    needs: ['Danger'],
    make: {
      scripts: { Danger: {} },
      children: [
        part('Plate', [0, 0.05, 0], m('box', [1.6, 0.1, 1.6], '#4a5058', { rough: 0.6 })),
        ...[-0.5, 0, 0.5].flatMap((x, i) =>
          [-0.5, 0, 0.5].map((z, j) =>
            part(`Spike ${i * 3 + j + 1}`, [x, 0.4, z], m('cone', [0.3, 0.7, 0.3], '#d9dee3', { metal: 0.9, rough: 0.25 })),
          ),
        ),
      ],
    },
  },
  Door: {
    needs: ['Door'],
    make: {
      children: [
        part('Left', [-1.15, 1.4, 0], m('box', [0.3, 2.8, 0.4], STONE, { rough: 0.95, bevel: 0.03 }), { body: 'fixed' }),
        part('Right', [1.15, 1.4, 0], m('box', [0.3, 2.8, 0.4], STONE, { rough: 0.95, bevel: 0.03 }), { body: 'fixed' }),
        part('Top', [0, 2.95, 0], m('box', [2.6, 0.3, 0.4], STONE, { rough: 0.95, bevel: 0.03 }), { body: 'fixed' }),
        part('Panel', [0, 1.4, 0], m('box', [2, 2.8, 0.16], WOOD, { bevel: 0.03 }), { body: 'moving', scripts: { Door: {} } }),
      ],
    },
  },
  Chest: {
    needs: ['Collect'],
    make: {
      scripts: { Collect: { adds: 10, reach: 1.6, effect: 'confetti', plays: 'win' } },
      children: [
        part('Box', [0, 0.32, 0], m('box', [1.1, 0.64, 0.7], WOOD, { bevel: 0.03, rough: 0.85 })),
        part('Lid', [0, 0.7, 0], m('cylinder', [0.7, 1.1, 0.7], '#9a6539', { rough: 0.85 }), { turn: [0, 0, 90] }),
        part('Band', [0, 0.5, 0], m('box', [0.16, 1.05, 0.76], '#e0b04a', { metal: 1, rough: 0.35 })),
        part('Lock', [0, 0.58, 0.4], m('box', [0.24, 0.26, 0.08], '#f0c75e', { metal: 1, rough: 0.3 })),
      ],
    },
  },
  Enemy: {
    needs: ['Danger', 'Health'],
    make: {
      tag: 'enemy',
      agent: { speed: 2.6, sees: 14 },
      scripts: { Danger: {}, Health: { life: 2, shows: '', safe: 0, loses: 'remove' } },
      children: [
        part('Body', [0, 0.75, 0], m('sphere', [1.2, 1.3, 1.2], '#8a4fd6', { rough: 0.6 })),
        part('Eye', [-0.24, 1, 0.48], m('sphere', [0.3, 0.34, 0.22], '#ffffff', { rough: 0.2 })),
        part('Eye 2', [0.24, 1, 0.48], m('sphere', [0.3, 0.34, 0.22], '#ffffff', { rough: 0.2 })),
        part('Pupil', [-0.22, 0.98, 0.58], m('sphere', [0.13, 0.16, 0.1], '#14121a')),
        part('Pupil 2', [0.22, 0.98, 0.58], m('sphere', [0.13, 0.16, 0.1], '#14121a')),
        part('Horn', [-0.34, 1.42, 0], m('cone', [0.22, 0.42, 0.22], '#f3ead8'), { turn: [0, 0, 20] }),
        part('Horn 2', [0.34, 1.42, 0], m('cone', [0.22, 0.42, 0.22], '#f3ead8'), { turn: [0, 0, -20] }),
        part('Foot', [-0.28, 0.1, 0.08], m('sphere', [0.4, 0.24, 0.5], '#6d3bb0')),
        part('Foot 2', [0.28, 0.1, 0.08], m('sphere', [0.4, 0.24, 0.5], '#6d3bb0')),
      ],
    },
  },
  Bullet: {
    needs: ['Bullet'],
    make: {
      mesh: m('sphere', [0.2, 0.2, 0.2], '#ffe27a', { glow: 5, shadow: false }),
      trail: { color: '#ffd23f', end: '#ff7a0000', width: 0.12, time: 0.12 },
      scripts: { Bullet: {} },
    },
  },
  Car: {
    make: {
      car: {},
      children: [
        part('Body', [0, 0.55, 0], m('box', [1.7, 0.55, 3.7], '#ff5a36', { bevel: 0.16, rough: 0.3, coat: 1 })),
        part('Cabin', [0, 1, -0.25], m('box', [1.4, 0.55, 1.8], '#1c2229', { bevel: 0.18, rough: 0.1 })),
        part('Light', [-0.55, 0.6, 1.82], m('box', [0.36, 0.16, 0.08], '#fff7e0', { glow: 3 })),
        part('Light 2', [0.55, 0.6, 1.82], m('box', [0.36, 0.16, 0.08], '#fff7e0', { glow: 3 })),
        part('Rear', [-0.55, 0.62, -1.83], m('box', [0.36, 0.14, 0.08], '#ff2f2f', { glow: 2 })),
        part('Rear 2', [0.55, 0.62, -1.83], m('box', [0.36, 0.14, 0.08], '#ff2f2f', { glow: 2 })),
      ],
    },
  },
  Ramp: { make: { mesh: m('wedge', [3, 1.4, 4], '#d8dde2', { rough: 0.8 }), body: 'fixed' } },
};
// the commands that put one of these into a project
export const addScript = n => ({ script: n, code: SCRIPTS[n].code });
export function addProp(doc, n) {
  return doc.prefabs[n]
    ? []
    : [...(PROPS[n].needs || []).filter(s => doc.scripts[s + '.js'] === undefined).map(addScript), { prefab: n, make: PROPS[n].make }];
}
