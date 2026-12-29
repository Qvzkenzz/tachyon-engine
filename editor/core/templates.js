// Games to start from. Each is made with the same commands an AI would use, so they are also good examples.
import { change } from './ops.js';
import { newDoc } from './doc.js';

const lib = (...n) => n.map(library => ({ library })),
  at = (prefab, places, more) => ({
    add: places.map(([x, z, turn, scale, y]) => ({
      prefab,
      at: [x, y ?? 0, z],
      ...(turn ? { turn: [0, turn, 0] } : {}),
      ...(scale ? { scale } : {}),
      ...more,
      ...(y === undefined ? { onto: 'ground' } : {}),
    })),
  }),
  ring = (n, r, cx = 0, cz = 0, from = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = from + (i / n) * Math.PI * 2;
      return [Math.round((cx + Math.cos(a) * r) * 100) / 100, Math.round((cz + Math.sin(a) * r) * 100) / 100];
    });
const ui = (name, text, spot = 'top left', size = 26) => ({ name, ui: { text, spot, size } }),
  box = (name, place, size, color, more) => ({
    name,
    at: place,
    mesh: { size, color, rough: 0.85, ...(more?.mesh || {}) },
    body: 'fixed',
    ...(more?.o || {}),
  });

const island = () => [
  { project: 'Coin island' },
  ...lib('Tree', 'Pine', 'Rock', 'Bush', 'Flower', 'Mushroom', 'House', 'Campfire', 'Lamp post', 'Crate', 'Coin', 'Gem', 'Flag', 'Talk'),
  {
    world: {
      sky: 'morning',
      fog: 0.003,
      rays: 0.25,
      clouds: 0.5,
      bloom: 0.06,
      sunHeight: 36,
      exposure: 0.72,
      saturation: 1.06,
      contrast: 1.1,
    },
  },
  {
    add: [
      {
        name: 'Island',
        terrain: { size: 120, detail: 144, hills: 6, wide: 34, edge: 'island', flat: 15, seed: 7, sand: 1, mid: '#5f8f3f', low: '#d3bd86' },
      },
      { name: 'Sea', at: [0, 0, 0], water: { size: [1200, 1200], waves: 0.22, clear: 7, color: '#0a5f78' } },
      { name: 'Grass', grass: { size: [84, 84], thick: 1.1, tall: 0.38, low: 1.9 } },
      { name: 'Player', person: { shirt: '#ff5a36', hair: '#5a3a22' }, player: {}, at: [0, 0, 11], turn: [0, 180, 0], onto: 'ground' },
    ],
  },
  { add: { name: 'Village' } },
  at(
    'House',
    [
      [-7, -6, 35],
      [6.5, -8, -25],
    ],
    { in: 'village' },
  ),
  at(
    'Lamp post',
    [
      [-2.6, -4],
      [3, 4.5],
    ],
    { in: 'village' },
  ),
  at('Campfire', [[1, -1]], { in: 'village' }),
  at(
    'Crate',
    [
      [-9.2, -1.5, 12],
      [-9.4, -0.3, 40],
    ],
    { in: 'village' },
  ),
  {
    add: {
      name: 'Sam',
      in: 'village',
      person: { shirt: '#3f8ee0', trousers: '#5a4636', play: 'wave' },
      at: [3.4, 0, 0.6],
      turn: [0, 40, 0],
      onto: 'ground',
      scripts: { Talk: { says: 'Find 12 coins, then climb to the flag!' } },
    },
  },
  {
    add: [
      { name: 'Forest', scatter: { prefab: 'Tree', count: 46, size: [92, 92], clear: 19, low: 1.8, steep: 26, solid: true, seed: 5 } },
      { name: 'Pines', scatter: { prefab: 'Pine', count: 34, size: [96, 96], clear: 24, low: 2.4, steep: 30, solid: true, seed: 11 } },
      {
        name: 'Rocks',
        scatter: { prefab: 'Rock', count: 26, size: [104, 104], clear: 17, low: 0.4, steep: 40, scale: [0.5, 1.5], solid: true, seed: 3 },
      },
      { name: 'Bushes', scatter: { prefab: 'Bush', count: 40, size: [84, 84], clear: 14, low: 1.8, scale: [0.6, 1.2], seed: 9 } },
      { name: 'Flowers', scatter: { prefab: 'Flower', count: 110, size: [70, 70], clear: 6, low: 1.9, scale: [0.8, 1.3], seed: 21 } },
    ],
  },
  { add: { name: 'Coins' } },
  at('Coin', [...ring(6, 5.2, 1, -1), ...ring(6, 21, 0, 0, 0.3)], { in: 'coins' }),
  at(
    'Gem',
    [
      [-24, 14],
      [25, 12],
      [4, -27],
    ],
    { in: 'coins' },
  ),
  at('Flag', [[-17, -22]]),
  { set: 'flag', to: { 'scripts.Win.needs': 12, 'scripts.Win.message': 'You found them all!' } },
  { add: ui('Score', 'Coins {score}') },
];

const hop = () => {
  const G = '#5aa552',
    D = '#7a5436',
    L = [],
    block = (n, x, w, top, h = 6) => {
      L.push(
        box(n, [x + w / 2, top - 0.3, 0], [w, 0.6, 4], G, { mesh: { bevel: 0.08 } }),
        box(n + ' soil', [x + w / 2, top - 0.6 - h / 2, 0], [w - 0.1, h, 3.8], D),
      );
    },
    ledge = (n, x, y, w = 3) => L.push(box(n, [x, y, 0], [w, 0.5, 3], '#d9a25b', { mesh: { bevel: 0.08 } }));
  block('Start', -10, 20, 0);
  block('Hill', 13.5, 9, 1.4, 8);
  block('Valley', 27, 14, 0);
  block('Far side', 48, 16, 2, 9);
  block('End', 70, 16, 3, 10);
  ledge('Step', 5.5, 1.9);
  ledge('Step 2', 9.6, 3.5);
  ledge('High', 18.5, 5);
  ledge('Cliff', 44.5, 3.4, 2.6);
  ledge('Sky', 57, 6);
  return [
    { project: 'Hop' },
    ...lib(
      'Coin',
      'Gem',
      'Flag',
      'Spikes',
      'Jump pad',
      'Checkpoint',
      'Cloud',
      'Tree',
      'Pine',
      'Bush',
      'Health',
      'Stomp',
      'Patrol',
      'Mover',
    ),
    { world: { flat: true, sky: 'color', color: '#a5dcf2', fog: 0, bloom: 0.05, far: 60, contrast: 1.08, vignette: 0.12 } },
    {
      add: [
        {
          name: 'Player',
          at: [-5, 0, 0],
          person: { shirt: '#ff5a36', height: 1.5, hair: '#2b2220' },
          player: { view: 'side', distance: 12.5, speed: 6, run: 8.5, jump: 10.5 },
          scripts: { Health: { life: 3, loses: 'restart' } },
        },
        { name: 'Ground', children: L },
      ],
    },
    {
      add: {
        name: 'Lift',
        at: [24.6, 0, 0],
        mesh: { size: [2.6, 0.4, 3], color: '#ffd23f', bevel: 0.08 },
        body: 'moving',
        scripts: { Mover: { by: [0, 3.4, 0], time: 2.4 } },
      },
    },
    {
      add: {
        name: 'Raft',
        at: [65.2, 1.6, 0],
        mesh: { size: [2.6, 0.4, 3], color: '#ffd23f', bevel: 0.08 },
        body: 'moving',
        scripts: { Mover: { by: [3, 0, 0], time: 2.2 } },
      },
    },
    {
      add: {
        name: 'Blob',
        tag: 'enemy',
        at: [32, 0.6, 0],
        scripts: { Patrol: { distance: 3, speed: 2 }, Stomp: { height: 0.5, bounce: 10 } },
        children: [
          { name: 'Body', mesh: { shape: 'sphere', size: [1.2, 1.1, 1.2], color: '#8a4fd6', rough: 0.5 } },
          { name: 'Eye', at: [-0.22, 0.22, 0.5], mesh: { shape: 'sphere', size: [0.26, 0.3, 0.18], color: '#ffffff' } },
          { name: 'Eye 2', at: [0.22, 0.22, 0.5], mesh: { shape: 'sphere', size: [0.26, 0.3, 0.18], color: '#ffffff' } },
          { name: 'Pupil', at: [-0.2, 0.22, 0.58], mesh: { shape: 'sphere', size: [0.12, 0.15, 0.1], color: '#14121a' } },
          { name: 'Pupil 2', at: [0.24, 0.22, 0.58], mesh: { shape: 'sphere', size: [0.12, 0.15, 0.1], color: '#14121a' } },
        ],
      },
    },
    {
      copy: 'blob',
      at: [
        [37.5, 0.6, 0],
        [54, 2.6, 0],
        [78, 3.6, 0],
      ],
    },
    { add: { name: 'Coins' } },
    {
      add: [
        [-1, 0],
        [1, 0],
        [3, 0],
        [5.5, 2.2],
        [9.6, 3.8],
        [16, 1.4],
        [18.5, 5.3],
        [20.5, 1.4],
        [24.6, 4.6],
        [30, 0],
        [34, 0],
        [44.5, 3.7],
        [51, 2],
        [57, 6.3],
        [60, 2],
        [74, 3],
        [76, 3],
      ].map(([x, y]) => ({ prefab: 'Coin', in: 'coins', at: [x, y, 0] })),
    },
    {
      add: [
        { prefab: 'Gem', in: 'coins', at: [58, 6.3, 0] },
        { prefab: 'Spikes', at: [39.4, 0, 0], scale: 0.8 },
        { prefab: 'Jump pad', at: [41, 0.12, 0] },
        { prefab: 'Checkpoint', at: [49.5, 2, 0] },
        { prefab: 'Flag', at: [83, 3, 0] },
      ],
    },
    {
      add: {
        name: 'Behind',
        children: [
          ...[
            [-14, -26, 26, 10],
            [10, -34, 34, 14],
            [38, -28, 28, 11],
            [64, -36, 38, 15],
            [92, -28, 30, 12],
          ].map(([x, z, w, h], i) => ({
            name: 'Mountain ' + (i + 1),
            at: [x, -8, z],
            mesh: { shape: 'cone', size: [w, h * 2.1, w * 0.6], color: i % 2 ? '#7fb9c4' : '#97cbd0', rough: 1, detail: 7, shadow: false },
          })),
          ...[
            [-8, 9, -14],
            [6, 11, -18],
            [21, 9.6, -15],
            [36, 11.4, -19],
            [52, 10, -15],
            [70, 12, -18],
            [84, 10.6, -14],
          ].map(([x, y, z], i) => ({ name: 'Cloud ' + (i + 1), prefab: 'Cloud', at: [x, y, z], scale: 0.8 + (i % 3) * 0.25 })),
        ],
      },
    },
    {
      add: {
        name: 'Trees',
        children: [
          [-8.4, 0],
          [2.4, 0],
          [14.6, 1.4],
          [28.4, 0],
          [36, 0],
          [53, 2],
          [61, 2],
          [72.5, 3],
          [80, 3],
        ].map(([x, y], i) => ({ prefab: i % 2 ? 'Pine' : 'Tree', at: [x, y, -1.35], scale: 0.72 })),
      },
    },
    {
      add: [
        ui('Score', 'Coins {score}'),
        { name: 'Hearts', ui: { kind: 'bar', spot: 'top right', width: 170, show: 'healthBar', fill: '#ff4f6d' } },
      ],
    },
  ];
};

const drive = () => [
  { project: 'Hill drive' },
  ...lib('Car', 'Coin', 'Ramp', 'Tree', 'Pine', 'Rock', 'Bush', 'Barrel', 'Timer', 'Fence'),
  {
    world: {
      sky: 'sunset',
      haze: 0.9,
      clouds: 0.45,
      fog: 0.0022,
      rays: 0.25,
      bloom: 0.07,
      sunHeight: 16,
      sunTurn: 118,
      exposure: 0.78,
      contrast: 1.12,
    },
  },
  {
    script: 'Race',
    code: `// Counts the coins and shows the result
export default class Race {
  goal = 20; // 1 to 200, whole. Coins to win

  start() {
    this.game.state.score = 0;
    this.game.state.goal = this.goal;
    this.game.toast('Collect ' + this.goal + ' coins before time runs out', 3);
  }

  on_collected() {
    const timer = this.object.get('Timer');
    timer.left += 3;
    if (this.game.state.score < this.goal || timer.done) return;
    timer.done = true;
    this.game.sfx('win');
    this.game.menu('Finished with ' + Math.ceil(timer.left) + ' seconds left', { 'Drive again': () => this.game.restart() });
  }

  update() {
    const car = this.game.player;
    if (car?.car) this.game.state.speed = Math.round(Math.abs(car.car.speed) * 3.6);
  }
}
`,
  },
  {
    add: [
      {
        name: 'Hills',
        terrain: {
          size: 260,
          detail: 176,
          hills: 9,
          wide: 62,
          rough: 0.25,
          edge: 'bowl',
          flat: 22,
          seed: 12,
          mid: '#7d8c3f',
          low: '#b99f68',
          high: '#86694f',
        },
      },
      { prefab: 'Car', name: 'Car', at: [0, 1.4, 12], turn: [0, 180, 0] },
      { name: 'Rules', scripts: { Race: {}, Timer: { seconds: 60, message: 'Out of time' } } },
    ],
  },
  { add: { name: 'Coins' } },
  at('Coin', [[0, 0], [0, -6], [0, -12], ...ring(7, 34, 0, 0, 0.2), ...ring(8, 58, 6, -4), ...ring(8, 82, 0, 0, 0.5)], {
    in: 'coins',
    scale: 1.9,
  }),
  { add: { name: 'Ramps' } },
  at(
    'Ramp',
    [
      [0, -24, 0, 1.4],
      [38, 6, 90, 1.5],
      [-42, -14, 270, 1.5],
      [12, 56, 180, 1.6],
    ],
    { in: 'ramps' },
  ),
  { add: { name: 'Barrels', at: [0, 0, 0] } },
  at(
    'Barrel',
    [
      [-5, -30],
      [-3.9, -30.3],
      [-4.5, -29.2],
      [46, 24],
      [47.2, 24.4],
      [-30, 40],
    ],
    { in: 'barrels' },
  ),
  {
    add: [
      {
        name: 'Trees',
        scatter: { prefab: 'Tree', count: 120, size: [220, 220], clear: 26, steep: 24, seed: 4, solid: true, scale: [1, 1.7] },
      },
      {
        name: 'Pines',
        scatter: { prefab: 'Pine', count: 120, size: [230, 230], clear: 40, steep: 34, seed: 8, solid: true, scale: [1.1, 2] },
      },
      { name: 'Rocks', scatter: { prefab: 'Rock', count: 60, size: [230, 230], clear: 30, seed: 6, solid: true } },
      { name: 'Grass', grass: { size: [120, 120], thick: 0.7, tall: 0.5 } },
      ui('Coins text', '{score} / {goal}', 'top left', 30),
      ui('Time', '{time}', 'top', 44),
      ui('Speed', '{speed} km/h', 'bottom right', 30),
    ],
  },
];

const arena = () => {
  const W = '#7b7f86',
    w = (n, p, s, o) => box(n, p, s, W, { mesh: { bevel: 0.05 }, ...o });
  return [
    { project: 'Night watch' },
    ...lib('Enemy', 'Bullet', 'Crate', 'Barrel', 'Fuel drum', 'Lamp post', 'Heart', 'Spawner', 'Shoot'),
    {
      world: {
        sky: 'night',
        fog: 0.012,
        fogColor: '#10131c',
        exposure: 1.5,
        bloom: 0.14,
        vignette: 0.4,
        contrast: 1.1,
        saturation: 0.72,
        warmth: 0.18,
      },
    },
    {
      script: 'Waves',
      code: `// Adds a point for each enemy beaten, and shows how to play
export default class Waves {
  start() {
    this.game.state.score = 0;
    this.game.toast(this.input.touch ? 'Hold Fire to shoot' : 'Click to shoot. W A S D to move', 4);
  }

  on_gone(thing) {
    if (thing.tag !== 'enemy') return;
    this.game.state.score += 1;
    if (this.game.state.score % 10 === 0) this.game.toast(this.game.state.score + ' beaten!', 1.5);
  }
}
`,
    },
    {
      add: [
        {
          name: 'Player',
          at: [0, 0, 12],
          turn: [0, 180, 0],
          person: {},
          player: { view: 'first', speed: 5.5, run: 8 },
          scripts: { Shoot: { prefab: 'Bullet', every: 0.16 }, Health: { life: 5 } },
        },
        {
          name: 'Yard',
          children: [
            box('Ground', [0, -0.5, 0], [46, 1, 46], '#5c5e62', { mesh: { rough: 0.95 } }),
            w('Wall', [0, 1.6, -23], [46, 3.2, 1]),
            w('Wall 2', [0, 1.6, 23], [46, 3.2, 1]),
            w('Wall 3', [-23, 1.6, 0], [1, 3.2, 46]),
            w('Wall 4', [23, 1.6, 0], [1, 3.2, 46]),
            w('Block', [-8, 1, -5], [5, 2, 3]),
            w('Block 2', [9, 1.4, -8], [3, 2.8, 6]),
            w('Block 3', [8, 0.8, 8], [6, 1.6, 2.4]),
            w('Block 4', [-11, 1.2, 9], [2.4, 2.4, 6]),
            { name: 'Top', at: [-8, 2.15, -5], mesh: { size: [5.4, 0.3, 3.4], color: '#7a8592', bevel: 0.04 }, body: 'fixed' },
          ],
        },
      ],
    },
    { add: { name: 'Lamps' } },
    {
      add: [
        [-14, -14],
        [14, -14],
        [-14, 14],
        [14, 14],
        [0, -3],
      ].map(([x, z]) => ({ prefab: 'Lamp post', in: 'lamps', at: [x, 0, z] })),
    },
    { add: { name: 'Things' } },
    {
      add: [
        ...[
          [-4, 0.5, -10],
          [-3, 0.5, -10.4],
          [-3.5, 1.5, -10.2],
          [14, 0.5, 3],
          [15.1, 0.5, 3.3],
          [3, 0.5, 16],
        ].map(p => ({ prefab: 'Crate', in: 'things', at: p })),
        ...[
          [5, 0.55, -14],
          [-16, 0.55, 1],
          [17, 0.55, 14],
        ].map(p => ({ prefab: 'Fuel drum', in: 'things', at: p })),
        ...[
          [-6, 0.55, 15],
          [12, 0.55, -17],
        ].map(p => ({ prefab: 'Barrel', in: 'things', at: p })),
        { prefab: 'Heart', in: 'things', at: [-8, 2.3, -5] },
        { prefab: 'Heart', in: 'things', at: [18, 0, -18] },
      ],
    },
    {
      add: [
        { name: 'Spawner', at: [0, 0, -14], scripts: { Spawner: { prefab: 'Enemy', every: 2.4, most: 14, area: 9, faster: 0.12 } } },
        { name: 'Waves', scripts: ['Waves'] },
        { name: 'Moonlight', at: [0, 14, 0], light: { power: 150, radius: 42, color: '#d5dcf2' } },
        ui('Score', 'Beaten {score}'),
        { name: 'Life', ui: { kind: 'bar', spot: 'bottom left', width: 220, show: 'healthBar', fill: '#ff4f6d' } },
        { name: 'Aim', ui: { text: '+', spot: 'center', size: 26 } },
      ],
    },
  ];
};

const blocks = () => [
  { project: 'Knock it down' },
  ...lib('Fuel drum', 'Tree', 'Cloud'),
  { world: { sky: 'day', fog: 0.003, bloom: 0.05, sunTurn: 40, exposure: 0.74, contrast: 1.12 } },
  { material: 'Red', to: { color: '#ff5a4a', rough: 0.45 } },
  { material: 'Yellow', to: { color: '#ffcf3f', rough: 0.45 } },
  { material: 'Blue', to: { color: '#3f8ee0', rough: 0.45 } },
  { material: 'Cream', to: { color: '#f4ead6', rough: 0.7 } },
  {
    script: 'Cannon',
    code: `// Tap or click anywhere to throw a ball there
export default class Cannon {
  ball = 'Ball'; // prefab
  speed = 26; // 5 to 80, metres a second
  balls = 12; // 1 to 99, whole

  start() {
    this.left = this.balls;
    this.game.state.balls = this.left;
    this.game.state.score = 0;
    this.input.on('tap', p => this.fire(p));
  }

  fire({ x, y }) {
    if (this.left <= 0) return;
    this.left -= 1;
    this.game.state.balls = this.left;
    const { from, dir } = this.camera.ray(x, y);
    const ball = this.game.spawn(this.ball, from.map((v, i) => v + dir[i] * 1.5));
    ball.velocity = { x: dir[0] * this.speed, y: dir[1] * this.speed + 2, z: dir[2] * this.speed };
    this.game.sfx('whoosh');
    if (this.left === 0) this.game.after(5, () => {
      this.game.menu('You knocked down ' + this.game.state.score, { 'Play again': () => this.game.restart() });
    });
  }
}
`,
  },
  {
    script: 'Block',
    code: `// Counts itself when it falls off the platform
export default class Block {
  update() {
    if (this.done || this.object.world[1] > 0.9) return;
    this.done = true;
    this.game.state.score = (this.game.state.score || 0) + 1;
    this.game.sfx('pop');
    this.game.burst('dust', this.object);
  }
}
`,
  },
  {
    prefab: 'Ball',
    make: {
      mesh: { shape: 'sphere', size: [0.9, 0.9, 0.9], color: '#22262c', rough: 0.3, metal: 0.4 },
      body: { mass: 40, fast: true, bounce: 0.2 },
      trail: { color: '#ffffffaa', width: 0.5, time: 0.25 },
    },
  },
  { prefab: 'Block', make: { mesh: { size: [1, 1, 1], bevel: 0.06, material: 'Red' }, body: { friction: 0.8 }, scripts: ['Block'] } },
  {
    add: [
      box('Ground', [0, -0.5, 0], [120, 1, 120], '#74a34c', { mesh: { rough: 1 } }),
      { name: 'Platform', at: [0, 0.6, 0], mesh: { shape: 'cylinder', size: [13, 1.2, 13], color: '#f0f3f5', rough: 0.7 }, body: 'fixed' },
      { name: 'Tower' },
      {
        name: 'Camera',
        at: [0, 6.4, 17],
        turn: [10, 180, 0],
        camera: { mode: 'orbit', target: 'platform', distance: 18 },
        scripts: ['Cannon'],
      },
      ui('Balls', 'Balls {balls}'),
      ui('Score', '{score} down', 'top right'),
    ],
  },
  {
    add: [0, 1, 2, 3, 4, 5].flatMap(y => {
      const n = 6 - y;
      return Array.from({ length: n }, (_, i) => ({
        prefab: 'Block',
        in: 'tower',
        at: [(i - (n - 1) / 2) * 1.04, 1.7 + y, 0],
        ...(y % 3 ? { mesh: { material: y % 3 === 1 ? 'Yellow' : 'Blue' } } : {}),
      }));
    }),
  },
  {
    add: [
      [-4.2, 2.4],
      [4.2, 2.4],
    ].flatMap(([x, z], k) =>
      [0, 1, 2].map(y => ({
        prefab: 'Block',
        in: 'tower',
        at: [x, 1.7 + y, z],
        mesh: { material: y % 2 ? 'Cream' : k ? 'Blue' : 'Yellow' },
      })),
    ),
  },
  {
    add: [
      { prefab: 'Fuel drum', at: [0, 1.75, -2.4] },
      { prefab: 'Fuel drum', at: [-2.6, 1.75, 2.6] },
      { name: 'Trees', scatter: { prefab: 'Tree', count: 60, size: [110, 110], clear: 24, seed: 3, scale: [1, 1.8] } },
      ...[
        [-18, 16, -30],
        [10, 19, -40],
        [30, 15, -26],
      ].map(p => ({ prefab: 'Cloud', at: p, scale: 2 })),
    ],
  },
];

const blank3 = () => [
  { project: 'My game' },
  { world: { exposure: 0.8 } },
  {
    add: [
      box('Ground', [0, -0.5, 0], [40, 1, 40], '#9aa0a6', { mesh: { rough: 0.9 } }),
      { name: 'Player', at: [0, 0, 4], turn: [0, 180, 0], person: {}, player: {} },
    ],
  },
];
const blank2 = () => [
  { project: 'My 2D game' },
  { world: { flat: true, sky: 'color', color: '#a9d8ee', fog: 0, tone: 'none', vignette: 0 } },
  {
    add: [
      {
        name: 'Player',
        at: [0, 1, 0],
        mesh: { shape: 'capsule', size: [0.9, 1.6, 0.9], color: '#ff5a36' },
        player: { view: 'side', distance: 14 },
      },
      box('Ground', [0, -0.5, 0], [30, 1, 3], '#5aa552'),
      box('Ledge', [7, 1.8, 0], [4, 0.5, 3], '#d9a25b'),
    ],
  },
];

export const TEMPLATES = {
  'Coin island': { about: 'Third person. Explore, collect, reach the flag', pic: 'island', make: island },
  Hop: { about: 'Side view. Run, jump and stomp', pic: 'hop', make: hop },
  'Hill drive': { about: 'A car, hills, ramps and a clock', pic: 'drive', make: drive },
  'Night watch': { about: 'First person. Hold off the waves', pic: 'arena', make: arena },
  'Knock it down': { about: 'Physics. Throw balls at a tower', pic: 'blocks', make: blocks },
  'Empty 3D': { about: 'A floor and a player', icon: 'cube', make: blank3 },
  'Empty 2D': { about: 'A flat world seen from the side', icon: 'two', make: blank2 },
};
export function build(name) {
  const r = change(newDoc(name), TEMPLATES[name].make());
  if (!r.ok) throw new Error(r.errors.map(e => `${e.command}: ${e.problem} ${e.fix || ''}`).join('\n'));
  return r.doc;
}
