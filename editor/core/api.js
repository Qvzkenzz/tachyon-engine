// What scripts can use. One line each: name, then what it does. The code editor's suggestions, the checks and the docs
// for AIs all come from these lists. `also` holds names that work but are not worth explaining up front.
const table = s =>
  s
    .trim()
    .split('\n')
    .map(l => {
      const i = l.indexOf('  ');
      const sig = l.slice(0, i).trim();
      return { sig, name: /^[\w$]+/.exec(sig)[0], call: sig.includes('('), about: l.slice(i).trim() };
    });

export const API = {
  object: {
    about: 'the object this script is on',
    list: table(`
x, y, z  its place in metres. y is up. Set them to move it
at(x, y, z)  put it somewhere
world  its place in the world as [x, y, z], even inside a parent
move(forward, right, up)  move the way it is facing
turnY, turnX, turnZ  its turn in radians. Use rad(90) for degrees
turn(x, y, z)  turn by an amount, in radians
face(target)  look at an object or [x, y, z]
distanceTo(target)  metres to an object or [x, y, z]
forward  the direction it faces as [x, y, z]
scale  its size as one number
size  [width, height, depth] of its mesh
color  its color, like '#ff8800'
alpha  0 is invisible, 1 is solid
visible  show or hide it
paint({ rough, metal, glow })  change how it looks
velocity  { x, y, z } in metres a second. Needs a Rigidbody
push(x, y, z)  a sudden shove. Needs a Rigidbody
hop(speed)  jump up. Needs a Rigidbody
play(clip, { loop, fade, speed })  play a model or person animation, or a timeline animation by name
act(move)  a Character Controller does one move, like 'punch', then goes on walking
goTo(target, { speed, near })  walk there round walls. await it to know when it arrives
stopWalking()  stop a goTo
watch(target)  a person or model turns its head to follow something
say(text)  a speech bubble
ragdoll()  a person goes limp. getUp() ends it
tween({ y: 3 }, seconds)  glide to new values. await it
get(script)  another script on this object, by name
send(message, data)  call on_message(data) in the scripts on this object
name, tag, id  as set in the editor
parent, children  the objects above and below it
light, sound, particles, trail, ui, car, walker, body  handles of its parts, when it has them
frozen  true stops a Character Controller from being steered
gone  true once it has been removed
remove()  take it out of the game`),
    also: 'pos q right shadow material clips speed model spin add detach hold bone on fire outline inHands app kids up fitted busy going slow reach talk morph morphs getUp still solid events kind items round tall radius anim playing height heightAt slopeAt float stopAnimation parts scripts turnX turnY turnZ y z tag id children particles sound trail ui car walker body emitter animator',
  },
  game: {
    about: 'the whole game',
    list: table(`
state  shared values, like game.state.score. A UI Element whose "Shows" is score keeps itself up to date
find(name)  an object by name, or null
findAll(tag)  every object with a tag or name
player  the object with the Character Controller, or null
spawn(prefab, [x, y, z], { turnY, parent })  add a copy of a prefab and get its object
load(scene)  open another scene
restart()  start this scene again
send(message, data)  call on_message(data) in every script
after(seconds, fn)  run something later. Stops by itself if this object is removed
every(seconds, fn)  run something again and again
wait(seconds)  await it inside an async function
time  seconds since the scene started
speed  1 is normal, 0.3 is slow motion, 0 stops time
pause(), resume(), paused  stop and go on
burst(effect, target, { count, scale })  sparks dust smoke fire magic confetti stars splash ring bubbles
sfx(name)  jump coin hit explosion laser power click step land lose win whoosh splash pop ring boing, or a sound file
shake(power)  shake the camera. 0.3 is a good hit
toast(text, seconds)  a short message on the screen
menu(title, { Play: fn, Quit: fn }, { text })  a menu over the game
raycast(from, direction, max)  the first thing on a line: { thing, point, distance, normal } or null
near([x, y, z], radius, tag)  objects close to a point
save(key, value)  keep something in this browser
saved(key, fallback)  read it again
scene  the name of the open scene
app  the Tachyon engine itself, for everything else`),
    also: 'resume paused objects dt over fade music stopMusic doc room join online random',
  },
  input: {
    about: 'keys, touch, mouse and gamepad',
    list: table(`
move  { x, y } from WASD, arrows, stick or touch. x is right, y is forward
down(name)  held right now: 'a', 'space', 'shift', 'click', or an action
pressed(name)  went down this frame. Actions: jump, fire, use, run, pause
released(name)  came up this frame
pointer  { x, y, down, dx, dy } on the screen
look  { x, y } how far the view was dragged this frame
touch  true on phones and tablets
map({ dash: ['shift', 'pad x'] })  name your own actions
on(event, fn)  'tap', 'down', 'move', 'up', 'key', 'wheel'
lock()  hide the mouse and use it to look round
rumble(power, ms)  shake the gamepad or phone`),
    also: 'wheel pinch pad actions sticks held tappable',
  },
  camera: {
    about: 'the view',
    list: table(`
shake(power, seconds)  0.3 is a good hit
follow(target, { distance, height, drag })  stay behind something
orbit(target, { distance })  the player turns round it by dragging
first(target, { height })  see through its eyes
at(x, y, z)  put it somewhere
look(target)  look at an object or [x, y, z]
relative()  input.move as a direction in the world: [x, z]
ground(x, y, height)  the spot on the floor under a point on the screen
ray(x, y)  { from, dir } through a point on the screen
screen(target)  where something is on the screen: { x, y, visible }
fly([{ at, look, time }])  a flight past each stop. await it
fov  how wide it sees, in degrees`),
    also: 'x y z target near far ortho roll yaw tilt forward free dist mode want',
  },
  physics: {
    about: 'the physics world, or null when nothing has a Rigidbody',
    list: table(`
ray(from, direction, max, ignore)  the first solid thing on a line
near([x, y, z], radius)  solid things close by
blast([x, y, z], radius, power)  an explosion that pushes things
join(a, b, { type, at, axis })  hinge, ball, fixed, slide, rope or spring
gravity  a number, or [x, y, z]`),
    also: 'add walker car time world step speed bodies',
  },
  sound: {
    about: 'all sound',
    list: table(`
volume  0 to 1, for everything
muted  true for silence
music(file, { volume })  play a file as music
song({ bpm, tracks: [{ wave, notes }] })  a tune from notes, no file needed
stopMusic()  stop it`),
    also: 'effects musicVolume load make hiss ctx unlock',
  },
  ui: {
    about: 'buttons and text made from code. Most screens are easier as UI Elements in the editor',
    list: table(`
text(text, { at: 'top left', size })  .set(new text)
button(label, fn, { at })  a button
bar({ at, value })  .value from 0 to 1
panel({ at, title })  a box to put more in
toast(text, seconds)  a short message
fade(color, seconds)  fade out. await it, then call what it gives back to fade in
theme({ color, round, font })  how it all looks`),
    also: 'slider toggle field image menu stick key clear',
  },
};
export const EVENTS = table(`
start()  once, when the scene is ready
update(dt)  every frame. dt is seconds, so multiply speeds by it
fixed(dt)  60 times a second, in step with physics
late(dt)  after every update, for cameras
hit(other, speed)  something touched it. Needs a Rigidbody. Triggers use this too
leave(other)  it stopped touching
tap()  clicked or tapped
press()  a finger or mouse went down on it
release()  and came up
over()  the mouse is on it
out()  and left
arrive()  a Nav Agent reached its target
jump()  a Character Controller jumped
land(speed)  and landed
end(clip)  an animation finished
removed()  just before it is taken out`);
export const HELPERS = table(`
rad(degrees)  degrees to radians
deg(radians)  radians to degrees
random(a, b)  a number between a and b
pick(list)  one thing from a list
lerp(a, b, t)  a blend. t from 0 to 1
clamp(x, a, b)  keep between two numbers
smoothstep(a, b, x)  a soft 0 to 1
noise(x, y, z)  smooth random, 0 to 1
quat  turns as quaternions
color(name)  [r, g, b, a] from 0 to 1`);
for (const k in API) {
  API[k].names = new Set([
    ...API[k].list.flatMap(e =>
      e.sig
        .split('  ')[0]
        .replace(/\(.*?\)/g, '')
        .split(/,\s*/)
        .map(s => s.trim()),
    ),
    ...API[k].also.split(' '),
  ]);
}
export const EVENT_NAMES = new Set(EVENTS.map(e => e.name)),
  HELPER_NAMES = new Set(HELPERS.map(e => e.name));
export const SELF = ['object', 'game', 'input', 'camera', 'physics', 'sound', 'ui', 'app', 'name'];

// Habits from other engines, and what to write here
export const HABITS = {
  transform: 'this.object already is the thing: this.object.x, .y, .z, .turnY',
  gameObject: 'use this.object',
  position: 'use x, y and z, or at(x, y, z)',
  rotation: 'use turnX, turnY and turnZ, in radians',
  eulerAngles: 'use turnX, turnY and turnZ, in radians',
  localScale: 'use scale, or size for one mesh',
  translate: 'use move(forward, right, up), or change x, y and z',
  Translate: 'use move(forward, right, up), or change x, y and z',
  Rotate: 'use turnY += rad(degrees) * dt',
  rotate: 'use turnY += rad(degrees) * dt',
  rotateY: 'use turnY += ...',
  LookAt: 'use face(target)',
  lookAt: 'use face(target) on objects, look(target) on the camera',
  GetComponent: "use get('Script name')",
  getComponent: "use get('Script name')",
  AddForce: 'use push(x, y, z)',
  addForce: 'use push(x, y, z)',
  applyImpulse: 'use push(x, y, z)',
  setVelocity: 'set velocity = { x, y, z }',
  Instantiate: 'use this.game.spawn(prefab, [x, y, z])',
  instantiate: 'use this.game.spawn(prefab, [x, y, z])',
  Destroy: 'use this.object.remove()',
  destroy: 'use remove()',
  SetActive: 'use visible = false, or remove()',
  isGrounded: 'use walker.grounded',
  getAxis: 'use input.move.x and input.move.y',
  GetAxis: 'use input.move.x and input.move.y',
  getKey: 'use input.down(name)',
  GetKey: 'use input.down(name)',
  GetKeyDown: 'use input.pressed(name)',
  isDown: 'use down(name)',
  deltaTime: 'update(dt) gives you dt',
  emit: 'use send(message, data)',
  loadScene: 'use load(scene)',
  LoadScene: 'use load(scene)',
  playSound: 'use sfx(name)',
  findByName: 'use find(name)',
  findByTag: 'use findAll(tag)',
  getObject: 'use find(name)',
  addScore: 'use state.score += 1',
};
