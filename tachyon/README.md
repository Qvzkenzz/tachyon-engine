# Tachyon 2.1

A 2D and 3D engine for the web. Write plain JavaScript and the graphics chip does the heavy work.

## Start

1. Open this folder in a terminal and run `npx serve`.
2. Open the address it prints. You should see a box you can tap.
3. Change `index.html` and refresh.

Double-clicking `index.html` won't work, because browsers only load modules from a web server.

## What's here

| File | What it is |
|---|---|
| `tachyon.js` | The engine, readable, about 220 KB zipped |
| `tachyon.min.js` | The same engine, smaller. Use this one when you publish |
| `tachyon-mesh.js` | Makes simpler versions of models. Loaded only when a model needs it |
| `tachyon-three.js` | Runs a Three.js project on Tachyon by changing one line. Needs `tachyon.js` next to it |
| `rapier3d.js`, `rapier2d.js` | Physics. Loaded only when you turn physics on, so keep them next to the engine |
| `tachyon.d.ts` | Types, so your code editor can suggest and check things |
| `GUIDE.md` | How everything works |
| `AGENTS.md`, `CLAUDE.md`, `llms.txt` | Rules that make AI agents build with Tachyon. Keep them in your project folder |
| `check.html` | Tests a phone, tablet or computer in about a minute |
| `examples/` | One short page for each idea |
| `game/` | Sky Marble, a finished game |

## The editor

There is a full game editor too, for the browser and as a desktop app: https://tachyon-engine.vercel.app/editor.html

## With a bundler

Copy the folder into your project and import it: `import { create } from './tachyon/tachyon.js'`. Keep the other `.js` files next to it, or tell physics where its file is: `create({ physics: { url: '/files/rapier3d.js' } })`.

## Which browsers

WebGPU or WebGL 2, whichever suits the device: iPhones and iPads start with WebGL 2. Tested in Chrome 159 (both), Firefox 155 and WebKit 26.6, the engine inside Safari, on a computer without a graphics card. It has not been tried on a real phone or iPad yet. `check.html` does that for you.

## Licence

MIT. See `LICENSE`. The physics, mesh and sharpening parts have their own licences in `THIRD-PARTY.txt`.
